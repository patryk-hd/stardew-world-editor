// Builds a temporary world in memory with the exported mod loaded, writes down what the game sees, and quits. Never saves.
using System.Text.Json;
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Graphics;
using StardewModdingAPI;
using StardewValley;
using StardewValley.Pathfinding;
using StardewValley.TerrainFeatures;

public class ModEntry : Mod
{
    public override void Entry(IModHelper helper)
    {
        string output = Environment.GetEnvironmentVariable("SMOKE_OUT"), id = Environment.GetEnvironmentVariable("SMOKE_MOD_ID");
        if (Environment.GetEnvironmentVariable("SMOKE_PLAY") is { Length: > 0 } play) { new Player(this, helper, JsonSerializer.Deserialize<List<Player.Act>>(play), output, id); return; }
        int ticks = 0; bool done = false;
        helper.Events.GameLoop.UpdateTicked += (_, _) =>
        {
            // Content Patcher needs a few ticks after launch before its changes are ready
            if (done || output == null || ++ticks < 90) return;
            done = true;
            var r = new SortedDictionary<string, object>();
            void Try(string name, Func<object> f) { try { r[name] = f(); } catch (Exception ex) { r[name] = "FAILED: " + ex.GetBaseException().Message; } }
            Try("world", () => { Game1.game1.loadForNewGame(); return $"{Game1.locations.Count} locations"; });
            foreach (var l in Game1.locations.Where(l => l.Name.StartsWith(id)).ToList())
                Try("area " + l.Name[id.Length..], () => new
                {
                    display = l.DisplayName, size = $"{l.Map.Layers[0].LayerWidth}x{l.Map.Layers[0].LayerHeight}", outdoors = l.IsOutdoors,
                    sheets = l.Map.TileSheets.Select(s => s.ImageSource.Replace('\\', '/')).ToArray(),
                    warps = l.warps.Select(w => $"{w.X},{w.Y} -> {w.TargetName} {w.TargetX},{w.TargetY}").ToArray(),
                    trees = l.terrainFeatures.Pairs.Select(p => $"{p.Value.GetType().Name} {(p.Value is FruitTree f ? f.treeId.Value : (p.Value as Tree)?.treeType.Value)} at {p.Key.X},{p.Key.Y}").OrderBy(s => s).ToArray(),
                    routeFromTown = string.Join(" > ", WarpPathfindingCache.GetLocationRoute("SeedShop", l.NameOrUniqueName, Gender.Undefined) ?? new[] { "none" }),
                    grass = l.doesTileHaveProperty(1, 1, "Type", "Back"),
                    actions = Enumerable.Range(0, l.Map.Layers[0].LayerWidth * l.Map.Layers[0].LayerHeight).Select(i => (x: i % l.Map.Layers[0].LayerWidth, y: i / l.Map.Layers[0].LayerWidth)).Select(t => (t.x, t.y, a: l.doesTileHaveProperty(t.x, t.y, "Action", "Buildings"))).Where(t => t.a != null).Select(t => $"{t.x},{t.y}: {t.a}").ToArray(),
                    solid = Enumerable.Range(0, l.Map.Layers[0].LayerWidth * l.Map.Layers[0].LayerHeight).Count(i => l.Map.GetLayer("Buildings").Tiles[i % l.Map.Layers[0].LayerWidth, i / l.Map.Layers[0].LayerWidth] != null),
                });
            Try("town warps", () => Game1.getLocationFromName("Town").warps.Where(w => w.TargetName.StartsWith(id)).Select(w => $"{w.X},{w.Y} -> {w.TargetName[id.Length..]} {w.TargetX},{w.TargetY}").ToArray());
            Try("town warp count", () => Game1.getLocationFromName("Town").warps.Count);
            // SMOKE_TILES lists extra tiles to read, such as "Town Back 5 60;Town Paths 8 61"
            foreach (string spec in (Environment.GetEnvironmentVariable("SMOKE_TILES") ?? "").Split(';', StringSplitOptions.RemoveEmptyEntries))
                Try("tile " + spec, () => { var p = spec.Split(' '); var t = Game1.getLocationFromName(p[0]).Map.GetLayer(p[1])?.Tiles[int.Parse(p[2]), int.Parse(p[3])]; return t == null ? "empty" : $"{t.TileSheet.ImageSource.Replace('\\', '/')}:{t.TileIndex}"; });
            Try("town animated", () => { var m = Game1.getLocationFromName("Town").Map; var b = m.GetLayer("Back"); int n = 0; for (int x = 0; x < b.LayerWidth; x++) for (int y = 0; y < b.LayerHeight; y++) if (b.Tiles[x, y] is xTile.Tiles.AnimatedTile) n++; return n; });
            Try("parsnip price", () => Game1.objectData["24"].Price);
            Try("parsnip pixels", () => { var t = Game1.content.Load<Texture2D>("Maps/springobjects"); var c = new Color[256]; t.GetData(0, new Rectangle(0, 16, 16, 16), c, 0, 256); return c.Count(p => p.R == 0x5b && p.G == 0x8c && p.B == 0x3a); });
            Try("items", () => Game1.objectData.Where(p => p.Key.StartsWith(id)).Select(p => { var item = ItemRegistry.Create("(O)" + p.Key); var d = ItemRegistry.GetDataOrErrorItem("(O)" + p.Key); return $"{item.DisplayName} {p.Value.Price}g error={d.IsErrorItem} texture={d.GetTexture().Width}x{d.GetTexture().Height}"; }).ToArray());
            Try("crops", () => Game1.cropData.Where(p => p.Key.StartsWith(id)).Select(p => { var c = new Crop(p.Key, 5, 5, Game1.getFarm()); return $"{p.Key[id.Length..]} harvest={c.indexOfHarvest.Value[id.Length..]} phases={string.Join(",", c.phaseDays)}"; }).ToArray());
            Try("shop", () => StardewValley.Internal.ShopBuilder.GetShopStock("SeedShop").Keys.Count(i => i.QualifiedItemId.Contains(id)));
            Try("shop rows", () => DataLoader.Shops(Game1.content)["SeedShop"].Items.Count);
            Try("people", () => { var l = new List<object>(); foreach (var k in Game1.characterData.Keys.Where(k => k.StartsWith(id) || (Environment.GetEnvironmentVariable("SMOKE_PEOPLE") ?? "").Split(',').Contains(k))) { var n = Game1.getCharacterFromName(k); n?.TryLoadSchedule(); l.Add(new { found = n != null, n?.displayName, at = $"{n?.currentLocation?.Name} {n?.TilePoint}", stops = n?.Schedule?.Select(p => $"{p.Key} {p.Value.targetLocationName} {p.Value.targetTile} in {p.Value.route?.Count ?? 0} steps").ToArray(), lines = n?.Dialogue.Count, portrait = n?.Portrait?.Width, schedule = n?.Schedule?.Count ?? 0, taste = n?.getGiftTasteForThisItem(ItemRegistry.Create("(O)24")) }); } return l; });
            File.WriteAllText(output, JsonSerializer.Serialize(r, new JsonSerializerOptions { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping }));
            Monitor.Log("Smoke test finished.", LogLevel.Info);
            Environment.Exit(0);
        };
    }
}

/// <summary>Starts a throwaway game and carries out a list of actions in it, such as walking onto a tile or taking a picture.</summary>
public class Player
{
    public class Act { public string Do { get; set; } public string Place { get; set; } public int X { get; set; } public int Y { get; set; } public int N { get; set; } public string Name { get; set; } }
    private readonly SortedDictionary<string, object> result = new(); private int wait, at, ticks; private bool started, ready; private string shot;
    public Player(Mod mod, IModHelper helper, List<Act> acts, string output, string id)
    {
        helper.Events.Display.Rendered += (_, _) =>
        {
            if (this.shot == null) return;
            var g = Game1.graphics.GraphicsDevice; int w = g.PresentationParameters.BackBufferWidth, h = g.PresentationParameters.BackBufferHeight; var raw = new Color[w * h]; g.GetBackBufferData(raw); var pixels = new Color[w * h];
            // the back buffer comes bottom row first, and menus wait on a layer of their own until the frame ends
            var ui = Game1.game1.uiScreen; Color[] over = null;
            if (ui != null) { var bound = g.GetRenderTargets(); g.SetRenderTarget(null); over = new Color[ui.Width * ui.Height]; ui.GetData(over); g.SetRenderTargets(bound); }
            for (int y = 0; y < h; y++) for (int x = 0; x < w; x++)
            {
                var c = raw[(h - 1 - y) * w + x];
                if (over != null) { var o = over[y * ui.Height / h * ui.Width + x * ui.Width / w]; float k = 1 - o.A / 255f; c = new Color((int)(o.R + c.R * k), (int)(o.G + c.G * k), (int)(o.B + c.B * k)); }
                c.A = 255; pixels[y * w + x] = c;
            }
            using var t = new Texture2D(g, w, h); t.SetData(pixels); using var f = File.Create(Path.Combine(Path.GetDirectoryName(output), this.shot + ".png")); t.SaveAsPng(f, w, h); this.shot = null;
        };
        helper.Events.GameLoop.UpdateTicked += (_, _) =>
        {
            if (++this.ticks < 90) return;
            if (!this.started)
            {
                if (Game1.activeClickableMenu is not StardewValley.Menus.TitleMenu title) return;
                this.started = true; Game1.player.Name = "Test"; Game1.player.farmName.Value = "Test"; Game1.player.favoriteThing.Value = "tests"; Game1.player.isCustomized.Value = true;
                title.createdNewCharacter(true); return;
            }
            if (!this.ready) { if (!Context.IsPlayerFree) return; this.ready = true; Game1.options.pauseWhenOutOfFocus = false; Game1.timeOfDay = 900; this.wait = 60; return; }
            if (this.shot != null || this.wait-- > 0) return;
            if (this.at >= acts.Count) { File.WriteAllText(output, JsonSerializer.Serialize(this.result, new JsonSerializerOptions { WriteIndented = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping })); Environment.Exit(0); }
            var a = acts[this.at++]; this.wait = 5; string place = (a.Place ?? "").Replace("{{ModId}}", id);
            try
            {
                switch (a.Do)
                {
                    case "warp": Game1.warpFarmer(place, a.X, a.Y, 2); this.wait = 150; break;
                    case "stand": Game1.player.setTileLocation(new Vector2(a.X, a.Y)); this.wait = 20; break;
                    case "wait": this.wait = a.N; break;
                    case "walk": { var from = Game1.currentLocation; Game1.player.movementDirections.Clear(); Game1.player.movementDirections.Add(a.N); for (int i = 0; i < a.X * 16 && !Game1.isWarping && Game1.currentLocation == from; i++) Game1.player.MovePosition(Game1.currentGameTime, Game1.viewport, from); Game1.player.movementDirections.Clear(); this.wait = 120; break; } // N is the direction: 0 up, 1 right, 2 down, 3 left
                    case "shot": this.shot = a.Name; break;
                    case "close": Game1.exitActiveMenu(); Game1.dialogueUp = false; Game1.player.CanMove = true; break;
                    case "click": Game1.activeClickableMenu?.receiveLeftClick(Game1.uiViewport.Width / 2, Game1.uiViewport.Height / 2); break;
                    case "answer": ((StardewValley.Menus.DialogueBox)Game1.activeClickableMenu).selectedResponse = a.N; Game1.activeClickableMenu.receiveLeftClick(0, 0); this.wait = 40; break;
                    case "use": Call(helper, id, "UseAt", new Point(a.X, a.Y), (Action)(() => { })); this.wait = 40; break;
                    case "hold": { var old = Game1.player.Items[0]; Game1.player.Items[0] = ItemRegistry.Create(a.Name.Replace("{{ModId}}", id)); if (old != null) Game1.player.addItemToInventory(old); Game1.player.CurrentToolIndex = 0; break; }
                    case "hurt": foreach (var m in Game1.currentLocation.characters.OfType<StardewValley.Monsters.Monster>().ToList()) Game1.currentLocation.damageMonster(m.GetBoundingBox(), 9999, 9999, false, Game1.player); this.wait = 30; break;
                    case "skip": Game1.CurrentEvent?.skipEvent(); this.wait = 120; break;
                    case "date": Enum.TryParse(a.Name, true, out Season season); Game1.season = season; Game1.dayOfMonth = a.N - 1; Game1.player.isInBed.Value = true; Game1.NewDay(0f); this.wait = 600; break; // wakes up on that day
                    case "time": Game1.timeOfDay = a.N; break;
                    case "mail": Game1.currentLocation.mailbox(); this.wait = 90; break;
                    case "take": (Game1.activeClickableMenu as StardewValley.Menus.LetterViewerMenu)?.AcceptQuest(); this.wait = 20; break;
                    case "give": { var n = Game1.getCharacterFromName(a.Place) ; n.tryToReceiveActiveObject(Game1.player); this.wait = 60; break; }
                    case "event": Game1.currentLocation.startEvent(new Event(Game1.content.Load<Dictionary<string, string>>("Data/Events/" + place).First(p => p.Key.StartsWith(a.Name.Replace("{{ModId}}", id))).Value, null, a.Name.Replace("{{ModId}}", id))); this.wait = a.N; break;
                    case "talk": Game1.CurrentEvent.checkAction(new xTile.Dimensions.Location(a.X, a.Y), Game1.viewport, Game1.player); this.wait = 60; break;
                    case "locale": LocalizedContentManager.CurrentLanguageCode = Enum.Parse<LocalizedContentManager.LanguageCode>(a.Name); this.wait = 60; break;
                    case "text": this.result[a.Name] = Game1.content.Load<Dictionary<string, string>>(place).Where(p => p.Key.Contains(id)).Select(p => p.Key.Replace(id, "~") + " = " + p.Value.Replace(id, "~")).ToArray(); break;
                    case "wear": this.result["wear"] = new[] { "(H)", "(B)", "(S)" }.SelectMany(t => ItemRegistry.GetTypeDefinition(t).GetAllIds().Where(k => k.StartsWith(id)).Select(k => { var i = ItemRegistry.Create(t + k); var d = ItemRegistry.GetDataOrErrorItem(t + k); if (i is StardewValley.Objects.Hat h) Game1.player.Equip(h, Game1.player.hat); if (i is StardewValley.Objects.Boots b2) Game1.player.Equip(b2, Game1.player.boots); if (i is StardewValley.Objects.Clothing c2) Game1.player.Equip(c2, Game1.player.shirtItem); return $"{i.DisplayName} error={d.IsErrorItem} texture={d.GetTexture().Width}x{d.GetTexture().Height}"; })).ToArray(); this.wait = 30; break;
                    case "sleep": Game1.player.isInBed.Value = true; Game1.NewDay(0f); this.wait = 600; break;
                }
                if (a.Name != null && a.Do is "state") this.result[a.Name] = new
                {
                    place = Game1.currentLocation.NameOrUniqueName.Replace(id, "~"), tile = Game1.player.TilePoint.ToString(), day = Game1.dayOfMonth, scene = Game1.CurrentEvent?.id?.Replace(id, "~"), sceneStep = Game1.CurrentEvent?.CurrentCommand,
                    menu = Game1.activeClickableMenu is StardewValley.Menus.DialogueBox b ? b.getCurrentString() + (b.responses?.Length > 0 ? " [" + string.Join("|", b.responses.Select(q => q.responseText)) + "]" : "") : Game1.activeClickableMenu?.GetType().Name,
                    notices = Game1.hudMessages.Select(m => m.message).ToArray(), quests = Game1.player.questLog.Select(q => $"{q.questTitle}: {q.currentObjective} ({q.GetType().Name}, done={q.completed.Value})").ToArray(), mailbox = Game1.mailbox.Select(m => m.Replace(id, "~")).ToArray(), festival = Game1.CurrentEvent?.isFestival == true ? string.Join(", ", Game1.CurrentEvent.actors.Select(n => $"{n.Name} at {n.TilePoint}")) : null, today = Game1.whereIsTodaysFest, lewis = Game1.player.getFriendshipLevelForNPC("Lewis"), music = Game1.getMusicTrackName(), farming = Game1.player.experiencePoints[0], cooks = Game1.player.cookingRecipes.Count(), health = Game1.player.health, stamina = Game1.player.Stamina, money = Game1.player.Money,
                    objects = Game1.currentLocation.objects.Pairs.Where(p => p.Value.QualifiedItemId.Contains(id) || p.Value.bigCraftable.Value || p.Value is StardewValley.Objects.Chest || p.Value.IsSpawnedObject).Select(p => $"{p.Value.DisplayName} {p.Value.GetType().Name} at {p.Key.X},{p.Key.Y}").Take(12).ToArray(),
                    furniture = Game1.currentLocation.furniture.Select(f => $"{f.DisplayName} at {f.TileLocation.X},{f.TileLocation.Y}").Take(8).ToArray(),
                    enemies = Game1.currentLocation.characters.OfType<StardewValley.Monsters.Monster>().Select(m => $"{m.displayName} ({m.GetType().Name}, {m.Health} health, {m.DamageToFarmer} damage, {m.Sprite.textureName.Value.Replace(id, "~")}) at {m.TilePoint}").ToArray(),
                    bag = Game1.player.Items.Where(i => i != null && i is not StardewValley.Tool or StardewValley.Tools.MeleeWeapon).Select(i => $"{i.DisplayName} x{i.Stack}").ToArray(), debris = Game1.currentLocation.debris.Select(d => d.item?.DisplayName ?? d.itemId.Value).ToArray(),
                };
            }
            catch (Exception ex) { this.result["FAILED " + this.at + " " + a.Do] = ex.GetBaseException().ToString(); }
        };
    }
    private static void Call(IModHelper helper, string id, string method, params object[] args)
    {
        var info = helper.ModRegistry.Get(id + ".Code"); var mod = info.GetType().GetProperty("Mod")!.GetValue(info);
        mod.GetType().GetMethod(method, System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic)!.Invoke(mod, args);
    }
}
