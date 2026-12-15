using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;

// 把 .ico 的图标资源写入 PE 文件（替换 RT_GROUP_ICON / RT_ICON）
class IconPatcher
{
    const int RT_ICON = 3;
    const int RT_GROUP_ICON = 14;
    const uint LOAD_LIBRARY_AS_DATAFILE = 0x00000002;
    const uint LOAD_LIBRARY_AS_IMAGE_RESOURCE = 0x00000020;

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern IntPtr BeginUpdateResource(string file, bool deleteExistingResources);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool UpdateResource(IntPtr hUpdate, IntPtr type, IntPtr name, ushort lang, byte[] data, uint cb);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool EndUpdateResource(IntPtr hUpdate, bool discard);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern IntPtr LoadLibraryEx(string file, IntPtr hFile, uint flags);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool FreeLibrary(IntPtr hModule);

    delegate bool EnumResNameProc(IntPtr hModule, IntPtr type, IntPtr name, IntPtr lParam);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool EnumResourceNames(IntPtr hModule, IntPtr type, EnumResNameProc proc, IntPtr lParam);

    static List<int> EnumIds(string file, int type)
    {
        var ids = new List<int>();
        var h = LoadLibraryEx(file, IntPtr.Zero, LOAD_LIBRARY_AS_DATAFILE);
        if (h == IntPtr.Zero) h = LoadLibraryEx(file, IntPtr.Zero, LOAD_LIBRARY_AS_IMAGE_RESOURCE);
        if (h == IntPtr.Zero) return ids;
        try
        {
            EnumResNameProc cb = (m, t, name, l) =>
            {
                long v = name.ToInt64();
                if (v >> 16 == 0) ids.Add((int)v);
                return true;
            };
            EnumResourceNames(h, (IntPtr)type, cb, IntPtr.Zero);
        }
        finally { FreeLibrary(h); }
        return ids;
    }

    static void Main(string[] args)
    {
        if (args.Length < 2) { Console.WriteLine("usage: iconpatch <exe> <ico>"); return; }
        string exe = Path.GetFullPath(args[0]);
        string ico = Path.GetFullPath(args[1]);

        byte[] raw = File.ReadAllBytes(ico);
        int count = BitConverter.ToUInt16(raw, 4);
        var images = new List<Tuple<int, int, byte[]>>(); // (id, size, bytes)
        var groupEntries = new List<byte[]>();

        int offset = 6;
        for (int i = 0; i < count; i++)
        {
            int w = raw[offset], h = raw[offset + 1];
            int size = BitConverter.ToInt32(raw, offset + 8);
            int imgOff = BitConverter.ToInt32(raw, offset + 12);
            byte[] data = new byte[size];
            Array.Copy(raw, imgOff, data, 0, size);

            int id = i + 1;
            images.Add(Tuple.Create(id, size, data));

            byte[] ent = new byte[14];
            ent[0] = (byte)w; ent[1] = (byte)h;
            ent[2] = 0; ent[3] = 0;
            BitConverter.GetBytes((ushort)1).CopyTo(ent, 4);
            BitConverter.GetBytes((ushort)32).CopyTo(ent, 6);
            BitConverter.GetBytes(size).CopyTo(ent, 8);
            BitConverter.GetBytes((ushort)id).CopyTo(ent, 12);
            groupEntries.Add(ent);
            offset += 16;
        }

        byte[] group = new byte[6 + groupEntries.Count * 14];
        BitConverter.GetBytes((ushort)0).CopyTo(group, 0);
        BitConverter.GetBytes((ushort)1).CopyTo(group, 2);
        BitConverter.GetBytes((ushort)groupEntries.Count).CopyTo(group, 4);
        int p = 6;
        foreach (var e in groupEntries) { e.CopyTo(group, p); p += 14; }

        var oldGroupIds = EnumIds(exe, RT_GROUP_ICON);
        var oldIconIds = EnumIds(exe, RT_ICON);
        int groupId = oldGroupIds.Count > 0 ? oldGroupIds[0] : 1;

        IntPtr hU = BeginUpdateResource(exe, false);
        if (hU == IntPtr.Zero) { Console.WriteLine("BeginUpdateResource failed: " + Marshal.GetLastWin32Error()); return; }

        Console.WriteLine("old groups: " + string.Join(",", oldGroupIds) + " old icons: " + oldIconIds.Count);

        if (args.Length > 2 && args[2] == "clean")
        {
            foreach (var id in oldGroupIds) UpdateResource(hU, (IntPtr)RT_GROUP_ICON, (IntPtr)id, 0, null, 0);
            foreach (var id in oldIconIds) UpdateResource(hU, (IntPtr)RT_ICON, (IntPtr)id, 0, null, 0);
        }

        foreach (var img in images)
        {
            bool r1 = UpdateResource(hU, (IntPtr)RT_ICON, (IntPtr)img.Item1, 0, img.Item3, (uint)img.Item3.Length);
            if (!r1) Console.WriteLine("icon " + img.Item1 + " failed: " + Marshal.GetLastWin32Error());
        }
        bool r2 = UpdateResource(hU, (IntPtr)RT_GROUP_ICON, (IntPtr)groupId, 0, group, (uint)group.Length);
        if (!r2) Console.WriteLine("group failed: " + Marshal.GetLastWin32Error());

        bool ok = EndUpdateResource(hU, false);
        Console.WriteLine(ok ? "ICON_OK" : "ICON_FAIL " + Marshal.GetLastWin32Error());
    }
}
