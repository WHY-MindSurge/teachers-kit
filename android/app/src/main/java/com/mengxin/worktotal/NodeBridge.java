package com.mengxin.worktotal;

/** JNI 桥：调用 libnode 里的 node::Start 启动内嵌 Node.js 运行时（阻塞，放到后台线程执行）。 */
public final class NodeBridge {
    static {
        System.loadLibrary("native-lib");
        System.loadLibrary("node");
    }

    private NodeBridge() {}

    public static native int startNodeWithArguments(String[] args);
}
