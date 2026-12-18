#include <jni.h>
#include <cstring>
#include <cstdlib>
#include <string>
#include "node.h"
#include <pthread.h>
#include <unistd.h>
#include <android/log.h>

// 把 node 的 stdout/stderr 转到 logcat（tag: NODEJS-MOBILE）
static int pipe_stdout[2];
static int pipe_stderr[2];
static pthread_t thread_stdout;
static pthread_t thread_stderr;
static const char *ADBTAG = "NODEJS-MOBILE";

static void *thread_stderr_func(void *) {
    ssize_t n;
    char buf[2048];
    while ((n = read(pipe_stderr[0], buf, sizeof buf - 1)) > 0) {
        if (buf[n - 1] == '\n') --n;
        buf[n] = 0;
        __android_log_write(ANDROID_LOG_ERROR, ADBTAG, buf);
    }
    return nullptr;
}

static void *thread_stdout_func(void *) {
    ssize_t n;
    char buf[2048];
    while ((n = read(pipe_stdout[0], buf, sizeof buf - 1)) > 0) {
        if (buf[n - 1] == '\n') --n;
        buf[n] = 0;
        __android_log_write(ANDROID_LOG_INFO, ADBTAG, buf);
    }
    return nullptr;
}

static int start_redirecting_stdout_stderr() {
    setvbuf(stdout, nullptr, _IONBF, 0);
    pipe(pipe_stdout);
    dup2(pipe_stdout[1], STDOUT_FILENO);
    setvbuf(stderr, nullptr, _IONBF, 0);
    pipe(pipe_stderr);
    dup2(pipe_stderr[1], STDERR_FILENO);
    if (pthread_create(&thread_stdout, nullptr, thread_stdout_func, nullptr) == -1) return -1;
    pthread_detach(thread_stdout);
    if (pthread_create(&thread_stderr, nullptr, thread_stderr_func, nullptr) == -1) return -1;
    pthread_detach(thread_stderr);
    return 0;
}

// 对应 NodeBridge.startNodeWithArguments(String[] args)
extern "C" jint JNICALL
Java_com_mengxin_worktotal_NodeBridge_startNodeWithArguments(
        JNIEnv *env, jclass /* clazz */, jobjectArray arguments) {
    jsize argc = env->GetArrayLength(arguments);
    size_t total = 0;
    for (jsize i = 0; i < argc; i++) {
        jstring js = (jstring) env->GetObjectArrayElement(arguments, i);
        const char *s = env->GetStringUTFChars(js, nullptr);
        if (s) { total += strlen(s) + 1; env->ReleaseStringUTFChars(js, s); }
        env->DeleteLocalRef(js);
    }
    char *buf = (char *) calloc(total + 1, sizeof(char));
    char **argv = (char **) calloc(argc + 1, sizeof(char *));
    char *p = buf;
    for (jsize i = 0; i < argc; i++) {
        jstring js = (jstring) env->GetObjectArrayElement(arguments, i);
        const char *s = env->GetStringUTFChars(js, nullptr);
        if (s) {
            strcpy(p, s);
            argv[i] = p;
            p += strlen(s) + 1;
            env->ReleaseStringUTFChars(js, s);
        } else {
            argv[i] = p;
            p += 1;
        }
        env->DeleteLocalRef(js);
    }
    argv[argc] = nullptr;

    if (start_redirecting_stdout_stderr() == -1) {
        __android_log_write(ANDROID_LOG_ERROR, ADBTAG, "Couldn't redirect stdout/stderr to logcat.");
    }

    int ret = node::Start((int) argc, argv);
    free(argv);
    free(buf);
    return (jint) ret;
}
