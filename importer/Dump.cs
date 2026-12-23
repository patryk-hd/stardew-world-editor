// Turns loaded game assets into the editor's cache files. Shared by the importer and the in-game helper, so both write exactly the same bytes.
using System.Reflection;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Content;
using Newtonsoft.Json;
using Newtonsoft.Json.Converters;
using Newtonsoft.Json.Linq;
using xTile;
using xTile.Tiles;

static class Straight
{
    /// <summary>The game stores colours already multiplied by their alpha; PNG wants them as they were.</summary>
    public static void Alpha(byte[] px)
    {
        for (int i = 0; i < px.Length; i += 4)
        {
            int a = px[i + 3];
            if (a is 0 or 255) continue;
            for (int c = 0; c < 3; c++) px[i + c] = (byte)Math.Min(255, (px[i + c] * 255 + a / 2) / a);
        }
    }
}

static class Png
{
    static readonly uint[] Table = Enumerable.Range(0, 256).Select(n => { uint c = (uint)n; for (int k = 0; k < 8; k++) c = (c & 1) != 0 ? 0xEDB88320 ^ (c >> 1) : c >> 1; return c; }).ToArray();
    public static byte[] Encode(int w, int h, byte[] rgba)
    {
        var raw = new byte[h * (w * 4 + 1)];
        for (int y = 0; y < h; y++) Buffer.BlockCopy(rgba, y * w * 4, raw, y * (w * 4 + 1) + 1, w * 4);
        using var z = new MemoryStream();
        using (var d = new System.IO.Compression.ZLibStream(z, System.IO.Compression.CompressionLevel.Fastest, true)) d.Write(raw);
        using var o = new MemoryStream();
        o.Write(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 });
        Chunk(o, "IHDR", Be(w).Concat(Be(h)).Concat(new byte[] { 8, 6, 0, 0, 0 }).ToArray());
        Chunk(o, "IDAT", z.ToArray());
        Chunk(o, "IEND", Array.Empty<byte>());
        return o.ToArray();
    }
    static byte[] Be(int v) => new[] { (byte)(v >> 24), (byte)(v >> 16), (byte)(v >> 8), (byte)v };
    static void Chunk(Stream o, string type, byte[] body)
    {
        var all = System.Text.Encoding.ASCII.GetBytes(type).Concat(body).ToArray();
        uint c = 0xFFFFFFFF; foreach (var b in all) c = Table[(c ^ b) & 255] ^ (c >> 8);
        o.Write(Be(body.Length)); o.Write(all); o.Write(Be((int)(c ^ 0xFFFFFFFF)));
    }
}

/// <summary>Flattens an xTile map. Each cell is 0 (empty) or 1 + firstId(sheet) + tile index.</summary>
static class MapDump
{
    public static object Dump(Map map)
    {
        int next = 1;
        var first = new Dictionary<TileSheet, int>();
        var sheets = map.TileSheets.Select(s =>
        {
            first[s] = next; int count = s.SheetWidth * s.SheetHeight; next += count;
            var props = new SortedDictionary<int, Dictionary<string, string>>();
            for (int i = 0; i < count; i++) { var p = Props(s.TileIndexProperties[i]); if (p.Count > 0) props[i] = p; }
            return new { id = s.Id, image = s.ImageSource.Replace('\\', '/'), first = first[s], columns = s.SheetWidth, count, props };
        }).ToList();
        int w = map.Layers.Max(l => l.LayerWidth), h = map.Layers.Max(l => l.LayerHeight);
        var layers = map.Layers.Select(l =>
        {
            var cells = new int[w * h];
            var anim = new Dictionary<int, object>();
            var props = new Dictionary<int, Dictionary<string, string>>();
            for (int y = 0; y < l.LayerHeight; y++) for (int x = 0; x < l.LayerWidth; x++)
            {
                var t = l.Tiles[x, y]; if (t == null) continue;
                int at = y * w + x;
                if (t is AnimatedTile a)
                {
                    anim[at] = new { interval = a.FrameInterval, frames = a.TileFrames.Select(f => first[f.TileSheet] + f.TileIndex) };
                    cells[at] = first[a.TileFrames[0].TileSheet] + a.TileFrames[0].TileIndex;
                }
                else cells[at] = first[t.TileSheet] + t.TileIndex;
                var p = Props(t.Properties); if (p.Count > 0) props[at] = p;
            }
            return new { id = l.Id, visible = l.Visible, cells, anim, props };
        }).ToList();
        return new { w, h, props = Props(map.Properties), sheets, layers };
    }
    static Dictionary<string, string> Props(xTile.ObjectModel.IPropertyCollection p) => p == null ? new() : p.ToDictionary(k => k.Key, k => k.Value.ToString());
}

/// <summary>Describes the game's data classes, including the developer's own field notes.</summary>
class Schema
{
    public readonly SortedDictionary<string, object> Types = new(StringComparer.Ordinal);
    readonly Dictionary<string, string> docs = new();
    public Schema(string xml)
    {
        if (File.Exists(xml))
            foreach (var m in XDocument.Load(xml).Descendants("member"))
            {
                var s = m.Element("summary"); if (s == null) continue;
                foreach (var see in s.Descendants().Where(e => e.Attribute("cref") != null && e.IsEmpty).ToList())
                    see.ReplaceWith(((string)see.Attribute("cref")).Split('.', ':').Last());
                docs[(string)m.Attribute("name")] = Regex.Replace(s.Value, @"\s+", " ").Trim();
            }
    }
    public static string Name(Type t)
    {
        if (Nullable.GetUnderlyingType(t) is { } n) return Name(n) + "?";
        if (t == typeof(string)) return "string";
        if (t == typeof(bool)) return "bool";
        if (t == typeof(int) || t == typeof(long) || t == typeof(short) || t == typeof(byte)) return "int";
        if (t == typeof(float) || t == typeof(double)) return "float";
        if (t.IsGenericType && t.GetGenericTypeDefinition() == typeof(List<>)) return $"list<{Name(t.GetGenericArguments()[0])}>";
        if (t.IsGenericType && t.GetGenericTypeDefinition() == typeof(Dictionary<,>)) return $"dict<{Name(t.GetGenericArguments()[1])}>";
        return t.Name;
    }
    public void Add(Type t)
    {
        t = Nullable.GetUnderlyingType(t) ?? t;
        if (t.IsGenericType) { foreach (var a in t.GetGenericArguments()) Add(a); return; }
        if (t.IsArray) { Add(t.GetElementType()); return; }
        if (Types.ContainsKey(t.Name) || t.Namespace?.StartsWith("StardewValley") != true) return;
        if (t.IsEnum) { Types[t.Name] = new { @enum = Enum.GetNames(t) }; return; }
        Types[t.Name] = null;
        object blank = null; try { blank = Activator.CreateInstance(t); } catch { }
        var fields = new List<object>();
        // base-class fields first, in declaration order
        var chain = new Stack<Type>(); for (var c = t; c != null && c != typeof(object); c = c.BaseType) chain.Push(c);
        foreach (var c in chain)
            foreach (var m in c.GetMembers(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly).OrderBy(m => m.MetadataToken))
            {
                Type mt; object def = null;
                if (m is FieldInfo f) { mt = f.FieldType; if (blank != null) def = f.GetValue(blank); }
                else if (m is PropertyInfo p && p.CanWrite && p.GetIndexParameters().Length == 0) { mt = p.PropertyType; if (blank != null) def = p.GetValue(blank); }
                else continue;
                if (m.GetCustomAttributes().Any(a => a.GetType().Name is "JsonIgnoreAttribute" or "ContentSerializerIgnoreAttribute")) continue;
                bool optional = m.GetCustomAttributes().Any(a => a is ContentSerializerAttribute { Optional: true });
                docs.TryGetValue($"{(m is FieldInfo ? "F" : "P")}:{c.FullName}.{m.Name}", out string doc);
                fields.Add(new { name = m.Name, type = Name(mt), optional, doc, @default = def is null ? null : JToken.Parse(JsonConvert.SerializeObject(def, new StringEnumConverter(), new XnaConverter())) });
                Add(mt);
            }
        docs.TryGetValue("T:" + t.FullName, out string td);
        Types[t.Name] = new { doc = td, fields };
    }
}

/// <summary>Writes positions and areas the way Content Patcher expects them.</summary>
class XnaConverter : JsonConverter
{
    public override bool CanRead => false;
    public override bool CanConvert(Type t) => t == typeof(Rectangle) || t == typeof(Point) || t == typeof(Vector2) || t == typeof(Color);
    public override object ReadJson(JsonReader r, Type t, object e, JsonSerializer s) => throw new NotSupportedException();
    public override void WriteJson(JsonWriter w, object v, JsonSerializer s) => (v switch
    {
        Rectangle r => new JObject { ["X"] = r.X, ["Y"] = r.Y, ["Width"] = r.Width, ["Height"] = r.Height },
        Point p => new JObject { ["X"] = p.X, ["Y"] = p.Y },
        Vector2 q => new JObject { ["X"] = q.X, ["Y"] = q.Y },
        Color c => new JObject { ["R"] = c.R, ["G"] = c.G, ["B"] = c.B, ["A"] = c.A },
        _ => (JToken)JValue.CreateNull()
    }).WriteTo(w);
}
