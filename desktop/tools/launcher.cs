using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

// 作业统计大师启动器：带应用图标，负责拉起内置的 Electron 运行时
class Launcher
{
    [STAThread]
    static void Main(string[] args)
    {
        string dir = Path.GetDirectoryName(Application.ExecutablePath);
        string core = Path.Combine(dir, "core");
        string exe = Path.Combine(core, "electron.exe");
        if (!File.Exists(exe))
        {
            MessageBox.Show("缺少程序文件：core\\electron.exe\n请重新安装后再试。", "作业统计大师",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        try
        {
            var psi = new ProcessStartInfo(exe)
            {
                WorkingDirectory = core,
                UseShellExecute = false,
                Arguments = args.Length > 0 ? string.Join(" ", args) : ""
            };
            Process.Start(psi);
        }
        catch (Exception e)
        {
            MessageBox.Show("启动失败：" + e.Message, "作业统计大师",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}
