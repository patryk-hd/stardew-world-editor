// Runs inside a game the editor started, never in a player's own game. It starts a throwaway farm, then either
// writes down every asset as the installed mods have changed it, or takes the player to the place being edited.
using System.Collections;
using System.Reflection;
using HarmonyLib;
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Content;
using Microsoft.Xna.Framework.Graphics;
using Newtonsoft.Json;
using Newtonsoft.Json.Converters;
using Newtonsoft.Json.Linq;
using StardewModdingAPI;
using StardewValley;
using StardewValley.Menus;
using xTile;

public class HelperMod : Mod
{
    private static string home;
    private static string Env(string name) => Environment.GetEnvironmentVariable("WORLD_EDITOR_" + name) ?? "";
    private int ticks; private bool started, ready, done; private IEnumerator<int> work;

    public override void Entry(IModHelper helper)
    {
        home = Env("HOME"); string mode = Env("MODE");
        if (home == "" || mode == "") { this.Monitor.Log("This mod only works in games started by Stardew World Editor.", LogLevel.Info); return; }
        // keep saves and settings away from the player's own, on systems where the environment can't do it
        var harmony = new Harmony(this.ModManifest.UniqueID);
        harmony.Patch(AccessTools.Method(typeof(Program), nameof(Program.GetAppDataFolder)), prefix: new HarmonyMethod(typeof(HelperMod), nameof(Folder)));
        harmony.Patch(AccessTools.Method(typeof(Program), nameof(Program.GetLocalAppDataFolder)), prefix: new HarmonyMethod(typeof(HelperMod), nameof(Folder)));
        if (mode == "snapshot") { var seen = new Snapshot(this, Env("GAME"), Env("OUT")); this.work = seen.Run(); }

        helper.Events.GameLoop.UpdateTicked += (_, _) =>
        {
            if (this.done || ++this.ticks < 90) return;
            try { this.Step(mode); }
            catch (Exception ex) { this.done = true; this.Monitor.Log("The editor's helper stopped: " + ex, LogLevel.Error); if (mode == "snapshot") { File.WriteAllText(Path.Combine(home, "failed.txt"), ex.GetBaseException().Message); Environment.Exit(2); } }
        };
    }
    private static bool Folder(string subfolder, bool createIfMissing, ref string __result)
    {
        string path = Path.Combine(home, "config", "StardewValley", subfolder ?? ""); if (createIfMissing) Directory.CreateDirectory(path);
        __result = path; return false;
    }
    private void Step(string mode)
    {
        if (!this.started)
        {
            if (Game1.activeClickableMenu is not TitleMenu title) return;
            this.started = true; Game1.options.pauseWhenOutOfFocus = false;
            Game1.player.Name = "Farmer"; Game1.player.displayName = "Farmer"; Game1.player.farmName.Value = "Editor"; Game1.player.favoriteThing.Value = "modding"; Game1.player.isCustomized.Value = true;
            title.createdNewCharacter(true); return;
        }
        if (mode == "snapshot")
        {
            if (!Context.IsWorldReady) return;
            var until = DateTime.UtcNow.AddMilliseconds(120); // short turns keep the window answering
            while (DateTime.UtcNow < until) if (!this.work.MoveNext()) { this.done = true; Environment.Exit(0); }
            return;
        }
        if (!Context.IsPlayerFree) return;
        if (!this.ready) { this.ready = true; this.Begin(); return; }
        this.done = true; this.Arrive();
    }
    /// <summary>Sets the day up as asked.</summary>
    private void Begin()
    {
        if (Enum.TryParse(Env("SEASON"), true, out Season season) && season != Game1.season) { Game1.season = season; Game1.setGraphicsForSeason(); foreach (var l in Game1.locations) l.seasonUpdate(); }
        if (int.TryParse(Env("DAY"), out int day) && day is >= 1 and <= 28) Game1.dayOfMonth = day;
        if (int.TryParse(Env("TIME"), out int time) && time is >= 600 and < 2600) Game1.timeOfDay = time;
        Game1.player.Money = 100_000; Game1.player.increaseBackpackSize(24);
        foreach (string id in Env("ITEMS").Split('|', StringSplitOptions.RemoveEmptyEntries))
            if (ItemRegistry.Exists(id)) Game1.player.addItemToInventory(ItemRegistry.Create(id, id.StartsWith("(O)") ? 10 : 1));
    }
    private void Arrive()
    {
        string place = Env("PLACE"), scene = Env("SCENE"); int.TryParse(Env("X"), out int x); int.TryParse(Env("Y"), out int y);
        var there = place == "" ? null : Game1.getLocationFromName(place);
        if (place != "" && there == null) { this.Monitor.Log($"There is no place called \"{place}\", so you start at home.", LogLevel.Warn); this.Ready(); return; }
        if (scene != "") { if (!Game1.PlayEvent(scene, there, out bool valid, false, false)) this.Monitor.Log(valid ? $"The cutscene \"{scene}\" could not start." : $"The cutscene \"{scene}\" was not found in {place}.", LogLevel.Error); }
        else if (there != null) Game1.warpFarmer(place, x, y, 2);
        this.Ready();
    }
    private void Ready() => this.Monitor.Log("Your test farm is ready.", LogLevel.Info);
}

/// <summary>Writes the assets that mods changed or added, in the same format as the editor's own copy of the game.</summary>
public class Snapshot
{
    private readonly Mod mod; private readonly string game, output; private readonly Dictionary<string, Type> asked = new(StringComparer.OrdinalIgnoreCase); private readonly List<string> failed = new();
    private readonly JsonSerializerSettings json = new() { Converters = { new StringEnumConverter(), new XnaConverter() }, NullValueHandling = NullValueHandling.Include };
    public Snapshot(Mod mod, string game, string output)
    {
        this.mod = mod; this.game = game; this.output = output;
        // anything the game or a mod asks for is worth recording, even if no data table mentions it
        mod.Helper.Events.Content.AssetRequested += (_, e) => { lock (this.asked) this.asked.TryAdd(e.NameWithoutLocale.Name.Replace('\\', '/'), e.DataType); };
    }
    private static string Norm(string s) => s.Replace('\\', '/').Trim('/');

    public IEnumerator<int> Run()
    {
        var index = JObject.Parse(File.ReadAllText(Path.Combine(this.game, "index.json"))); JObject textures = (JObject)index["textures"], maps = (JObject)index["maps"], data = (JObject)index["data"];
        var raw = new ContentManager(Game1.content.ServiceProvider, Game1.content.RootDirectory); int count = 0, total = textures.Count + maps.Count + data.Count;
        var tables = new Dictionary<string, JToken>(); var schemaTypes = new Dictionary<string, Type>();
        void Tell() { if (++count % 20 == 0) File.WriteAllText(Path.Combine(this.output, "progress.txt"), $"{Math.Min(count, total)} {total}"); }

        foreach (string name in data.Properties().Select(p => p.Name).ToList())
        {
            if (this.Table(name, raw.Load<object>(name).GetType(), data) is { } t) tables[name] = t; Tell(); yield return 0;
        }
        // new people, places and events bring files of their own, named after them
        var pictures = new SortedSet<string>(StringComparer.Ordinal); var places = new SortedSet<string>(StringComparer.Ordinal);
        foreach (var (name, table) in tables) foreach (var v in table.SelectTokens("$..*").OfType<JValue>().Where(v => v.Type == JTokenType.String && v.Parent is JProperty p && (p.Name.EndsWith("Texture") || p.Name is "Portrait" or "Sprite" or "PaintMask"))) pictures.Add(Norm((string)v));
        var text = typeof(Dictionary<string, string>);
        foreach (var p in (tables.GetValueOrDefault("Data/Characters") as JObject)?.Properties() ?? Enumerable.Empty<JProperty>())
        {
            string look = (string)p.Value["TextureName"] ?? p.Name; pictures.Add("Characters/" + look); pictures.Add("Portraits/" + look);
            foreach (string folder in new[] { "Characters/Dialogue/", "Characters/schedules/" }) if (!data.ContainsKey(folder + p.Name)) { this.Table(folder + p.Name, text, data); yield return 0; }
        }
        foreach (var p in (tables.GetValueOrDefault("Data/Locations") as JObject)?.Properties() ?? Enumerable.Empty<JProperty>())
        {
            if ((string)(p.Value["CreateOnLoad"] as JObject)?["MapPath"] is { Length: > 0 } path) places.Add(Norm(path));
            if (!data.ContainsKey("Data/Events/" + p.Name)) { this.Table("Data/Events/" + p.Name, text, data); yield return 0; }
        }
        foreach (var p in (tables.GetValueOrDefault("Data/Buildings") as JObject)?.Properties() ?? Enumerable.Empty<JProperty>()) if (p.Value is JObject b && (string)b["IndoorMap"] is { Length: > 0 } inside) places.Add("Maps/" + inside);
        foreach (var f in (tables.GetValueOrDefault("Data/AdditionalFarms") as JArray) ?? new JArray()) { places.Add("Maps/" + (string)f["MapName"]); if ((string)f["IconTexture"] is { Length: > 0 } icon) pictures.Add(Norm(icon)); }
        foreach (string f in ((tables.GetValueOrDefault("Data/Festivals/FestivalDates") as JObject)?.Properties() ?? Enumerable.Empty<JProperty>()).Select(p => "Data/Festivals/" + p.Name)) if (!data.ContainsKey(f)) this.Table(f, text, data);
        lock (this.asked) foreach (var (name, type) in this.asked.ToList())
        {
            if (type == typeof(Texture2D) && !name.StartsWith("LooseSprites/font", StringComparison.OrdinalIgnoreCase)) pictures.Add(name);
            else if (type == typeof(Map)) places.Add(name);
        }

        // mods don't always write names the way the game does, so "Crops" and "crops" have to become one
        var known = textures.Properties().Concat(maps.Properties()).Select(p => p.Name).Concat(pictures).Concat(places).Distinct().GroupBy(n => n, StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);
        places = new SortedSet<string>(places.Select(n => known[n]), StringComparer.OrdinalIgnoreCase);
        places.UnionWith(maps.Properties().Select(p => p.Name));
        foreach (string name in places)
        {
            try
            {
                if (!Has<Map>(name)) continue; var m = Game1.content.Load<Map>(name);
                foreach (var s in m.TileSheets) pictures.Add(known.GetValueOrDefault(Norm(s.ImageSource), Norm(s.ImageSource)));
                this.Save($"maps/{name}.json", System.Text.Encoding.UTF8.GetBytes(JsonConvert.SerializeObject(MapDump.Dump(m))));
                maps[name] = JObject.FromObject(new { w = m.Layers.Max(l => l.LayerWidth), h = m.Layers.Max(l => l.LayerHeight) });
            }
            catch (Exception ex) { this.failed.Add($"{name}: {ex.GetBaseException().Message}"); }
            Tell(); yield return 0;
        }
        pictures = new SortedSet<string>(pictures.Select(n => known.GetValueOrDefault(n, n)), StringComparer.OrdinalIgnoreCase); pictures.UnionWith(textures.Properties().Select(p => p.Name));
        foreach (string name in pictures.Where(p => p.Length > 0))
        {
            try
            {
                if (!Has<Texture2D>(name)) continue; var t = Game1.content.Load<Texture2D>(name);
                if (t.Format == SurfaceFormat.Color)
                {
                    var px = new byte[t.Width * t.Height * 4]; t.GetData(px); Straight.Alpha(px);
                    this.Save($"textures/{name}.png", Png.Encode(t.Width, t.Height, px)); textures[name] = JObject.FromObject(new { w = t.Width, h = t.Height });
                }
            }
            catch (Exception ex) { this.failed.Add($"{name}: {ex.GetBaseException().Message}"); }
            Tell(); yield return 0;
        }
        index["mods"] = JArray.FromObject(this.mod.Helper.ModRegistry.GetAll().Where(m => m.Manifest.UniqueID != this.mod.ModManifest.UniqueID).Select(m => new { id = m.Manifest.UniqueID, name = m.Manifest.Name, version = m.Manifest.Version.ToString(), author = m.Manifest.Author, pack = m.IsContentPack }));
        index["failed"] = JArray.FromObject(this.failed);
        File.WriteAllText(Path.Combine(this.output, "index.json"), index.ToString(Formatting.None));
        this.mod.Monitor.Log($"Read {data.Count} data files, {maps.Count} maps and {textures.Count} pictures.", LogLevel.Info);
    }
    private static bool Has<T>(string name) { try { return Game1.content.DoesAssetExist<T>(name); } catch { return false; } }

    private static readonly MethodInfo LoadAs = typeof(LocalizedContentManager).GetMethods().First(m => m.Name == "Load" && m.IsGenericMethodDefinition && m.GetParameters().Length == 1), HasAs = typeof(Snapshot).GetMethod(nameof(Has), BindingFlags.Static | BindingFlags.NonPublic);
    /// <summary>Loads a table with its real type, so other mods' edits see what they expect.</summary>
    private JToken Table(string name, Type type, JObject index)
    {
        try
        {
            if (!(bool)HasAs.MakeGenericMethod(type).Invoke(null, new object[] { name })!) return null;
            object asset = LoadAs.MakeGenericMethod(type).Invoke(Game1.content, new object[] { name }); if (asset is not ICollection all || asset is not (IDictionary or IList)) return null;
            string body = JsonConvert.SerializeObject(asset, this.json); this.Save($"data/{name}.json", System.Text.Encoding.UTF8.GetBytes(body));
            index[name] = JObject.FromObject(new { kind = asset is IDictionary ? "dict" : "list", type = Schema.Name(type.GetGenericArguments().Last()), count = all.Count });
            return JToken.Parse(body);
        }
        catch (Exception ex) { this.failed.Add($"{name}: {ex.GetBaseException().Message}"); return null; }
    }
    /// <summary>Writes a file only if it differs from the game's own.</summary>
    private void Save(string rel, byte[] bytes)
    {
        string own = Path.Combine(this.game, rel), path = Path.GetFullPath(Path.Combine(this.output, rel)); if (!path.StartsWith(Path.GetFullPath(this.output) + Path.DirectorySeparatorChar)) return;
        if (File.Exists(own) && new FileInfo(own).Length == bytes.Length && File.ReadAllBytes(own).AsSpan().SequenceEqual(bytes)) return;
        Directory.CreateDirectory(Path.GetDirectoryName(path)!); File.WriteAllBytes(path, bytes);
    }
}
