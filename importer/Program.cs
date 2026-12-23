// Reads the player's own installed copy of Stardew Valley and writes a local cache the editor can use:
//   textures/**.png, maps/**.json, data/**.json, schema.json, index.json
// It only ever reads from the game folder.
using System.Collections;
using System.Collections.Concurrent;
using System.Text.RegularExpressions;
using Microsoft.Xna.Framework.Content;
using Microsoft.Xna.Framework.Graphics;
using Newtonsoft.Json;
using Newtonsoft.Json.Converters;
using xTile;

if (args.Length < 3) { Console.Error.WriteLine("usage: importer <Content folder> <DLL folder> <output folder>"); return 1; }
string content = Path.GetFullPath(args[0]), dlls = Path.GetFullPath(args[1]), output = Path.GetFullPath(args[2]);

foreach (string suffix in new[] { "", ", Microsoft.Xna.Framework.Graphics, Version=4.0.0.0, Culture=neutral, PublicKeyToken=842cf8be1de50553", ", MonoGame.Framework, Version=3.8.0.1641, Culture=neutral, PublicKeyToken=null", ", MonoGame.Framework" })
    ContentTypeReaderManager.AddTypeCreator("Microsoft.Xna.Framework.Content.Texture2DReader" + suffix, () => new RawTextureReader());
var locale = new Regex(@"\.[a-z]{2}-[A-Z]{2}$");
var skip = new[] { "Effects/", "Fonts/", "XACT/", "VolcanoLayouts/" };
var names = Directory.EnumerateFiles(content, "*.xnb", SearchOption.AllDirectories)
    .Select(p => Path.GetRelativePath(content, p).Replace('\\', '/')[..^4])
    .Where(n => !locale.IsMatch(n) && !n.EndsWith("_international") && !skip.Any(n.StartsWith))
    .OrderBy(n => n, StringComparer.Ordinal).ToList();

var json = new JsonSerializerSettings { Converters = { new StringEnumConverter(), new XnaConverter() }, NullValueHandling = NullValueHandling.Include };
var textures = new ConcurrentDictionary<string, object>();
var maps = new ConcurrentDictionary<string, object>();
var data = new ConcurrentDictionary<string, object>();
var types = new ConcurrentDictionary<string, Type>();
var failed = new ConcurrentBag<string>();
var mapLock = new object();

Parallel.ForEach(names, new ParallelOptions { MaxDegreeOfParallelism = Math.Max(2, Environment.ProcessorCount / 2) }, () => new ContentManager(new EmptyServices(), content), (name, _, cm) =>
{
    try
    {
        object asset;
        // the game's map reader shares state between threads, so maps must load one at a time
        if (name.StartsWith("Maps/")) lock (mapLock) asset = cm.Load<object>(name);
        else asset = cm.Load<object>(name);
        switch (asset)
        {
            case RawTexture t:
                Write($"textures/{name}.png", Png.Encode(t.Width, t.Height, t.Rgba));
                textures[name] = new { w = t.Width, h = t.Height };
                break;
            case Map m:
                Write($"maps/{name}.json", System.Text.Encoding.UTF8.GetBytes(JsonConvert.SerializeObject(MapDump.Dump(m))));
                maps[name] = new { w = m.Layers.Max(l => l.LayerWidth), h = m.Layers.Max(l => l.LayerHeight) };
                break;
            case IDictionary or IList:
                Write($"data/{name}.json", System.Text.Encoding.UTF8.GetBytes(JsonConvert.SerializeObject(asset, json)));
                var valueType = asset.GetType().GetGenericArguments().Last();
                types[name] = valueType;
                data[name] = new { kind = asset is IDictionary ? "dict" : "list", type = Schema.Name(valueType), count = ((ICollection)asset).Count };
                break;
        }
    }
    catch (Exception ex) { failed.Add($"{name}: {(ex.InnerException ?? ex).Message}"); }
    return cm;
}, cm => cm.Dispose());

var schema = new Schema(Path.Combine(dlls, "StardewValley.GameData.xml"));
foreach (var t in types.Values.Distinct()) schema.Add(t);
Write("schema.json", System.Text.Encoding.UTF8.GetBytes(JsonConvert.SerializeObject(schema.Types)));
Write("index.json", System.Text.Encoding.UTF8.GetBytes(JsonConvert.SerializeObject(new {
    textures = new SortedDictionary<string, object>(textures, StringComparer.Ordinal),
    maps = new SortedDictionary<string, object>(maps, StringComparer.Ordinal),
    data = new SortedDictionary<string, object>(data, StringComparer.Ordinal),
    failed = failed.OrderBy(f => f) })));
Console.WriteLine($"Imported {textures.Count} textures, {maps.Count} maps, {data.Count} data files; {failed.Count} skipped.");
foreach (var f in failed.OrderBy(f => f).Take(20)) Console.WriteLine("  skipped " + f);
return 0;

void Write(string rel, byte[] bytes)
{
    string path = Path.Combine(output, rel);
    Directory.CreateDirectory(Path.GetDirectoryName(path));
    File.WriteAllBytes(path, bytes);
}

class EmptyServices : IServiceProvider { public object GetService(Type t) => null; }

class RawTexture { public int Width, Height; public byte[] Rgba; }

/// <summary>Reads texture pixels straight from the file, so no graphics device is needed.</summary>
class RawTextureReader : ContentTypeReader<RawTexture>
{
    protected override RawTexture Read(ContentReader r, RawTexture existing)
    {
        var format = (SurfaceFormat)r.ReadInt32();
        int w = r.ReadInt32(), h = r.ReadInt32(), levels = r.ReadInt32();
        byte[] px = null;
        for (int i = 0; i < levels; i++) { var b = r.ReadBytes(r.ReadInt32()); if (i == 0) px = b; }
        if (format != SurfaceFormat.Color) throw new NotSupportedException($"texture format {format}");
        Straight.Alpha(px);
        return new RawTexture { Width = w, Height = h, Rgba = px };
    }
}
