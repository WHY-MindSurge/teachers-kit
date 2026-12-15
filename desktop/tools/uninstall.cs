using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using Microsoft.Win32;

// 作业统计大师 卸载程序（独立小体积，由安装程序放入安装目录）
class Uninstaller
{
    const string AppName = "作业统计大师";
    const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\TeachersKit";

    static string ArgVal(string key)
    {
        foreach (string a in Environment.GetCommandLineArgs())
            if (a.StartsWith(key + "=", StringComparison.OrdinalIgnoreCase))
                return a.Substring(key.Length + 1).Trim('"');
        return null;
    }

    static bool Silent()
    {
        foreach (string a in Environment.GetCommandLineArgs())
            if (string.Equals(a, "--silent", StringComparison.OrdinalIgnoreCase)) return true;
        return false;
    }

    [STAThread]
    static void Main()
    {
        Application.EnableVisualStyles();
        string dir = ArgVal("--dir");
        if (dir == null)
        {
            using (RegistryKey k = Registry.CurrentUser.OpenSubKey(UninstallKey))
                if (k != null) dir = k.GetValue("InstallLocation") as string;
        }
        if (dir == null) dir = Path.GetDirectoryName(Application.ExecutablePath);

        if (!Silent())
        {
            DialogResult r = MessageBox.Show(
                "确定要卸载 " + AppName + " 吗？\n\n" + dir +
                "\n\n学生、作业等数据会保留在系统用户目录中，重新安装后仍可继续使用。",
                AppName, MessageBoxButtons.YesNo, MessageBoxIcon.Question);
            if (r != DialogResult.Yes) return;
        }

        try
        {
            string deskTop = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), AppName + ".lnk");
            string startMenu = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), AppName + ".lnk");
            foreach (string lnk in new string[] { deskTop, startMenu })
                if (File.Exists(lnk)) File.Delete(lnk);
            Registry.CurrentUser.DeleteSubKeyTree(UninstallKey, false);

            string cmd = "ping 127.0.0.1 -n 3 >nul & rmdir /s /q \"" + dir + "\"";
            Process.Start(new ProcessStartInfo("cmd.exe", "/c " + cmd)
            {
                WindowStyle = ProcessWindowStyle.Hidden,
                UseShellExecute = false
            });
            if (!Silent())
                MessageBox.Show("已卸载 " + AppName + "。", AppName, MessageBoxButtons.OK, MessageBoxIcon.Information);
            Environment.Exit(0);
        }
        catch (Exception e)
        {
            if (!Silent())
                MessageBox.Show("卸载时出错：" + e.Message, AppName, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Environment.Exit(1);
        }
    }
}
