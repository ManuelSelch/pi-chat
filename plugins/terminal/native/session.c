#define _POSIX_C_SOURCE 200809L
#include <errno.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

static pid_t parse_pid(const char *text) {
  char *end = NULL;
  errno = 0;
  long value = strtol(text, &end, 10);
  if (errno || !end || *end || value <= 0 || (long)(pid_t)value != value) return -1;
  return (pid_t)value;
}

int main(int argc, char **argv) {
  if (argc >= 3 && !strcmp(argv[1], "--members")) {
    pid_t root = parse_pid(argv[2]);
    if (root <= 0 || getsid(root) != root) return 1;
    for (int i = 3; i < argc; i++) {
      pid_t pid = parse_pid(argv[i]);
      if (pid > 0 && getsid(pid) == root) printf("%ld\n", (long)pid);
    }
    return 0;
  }
  if (argc < 4 || strcmp(argv[1], "--shell")) return 2;
  // node-pty makes this supervisor the session leader. Keep it alive until host
  // cleanup, even after the interactive shell exits, so its SID cannot recycle.
  signal(SIGTTOU, SIG_IGN);
  pid_t child = fork();
  if (child < 0) return 3;
  if (child == 0) {
    if (setpgid(0, 0) < 0) _exit(4);
    if (tcsetpgrp(STDIN_FILENO, getpid()) < 0) _exit(5);
    signal(SIGTTOU, SIG_DFL);
    execv(argv[3], argv + 3);
    perror("Unable to start terminal shell");
    _exit(127);
  }
  // Either side may win the process-group race; EACCES means exec already won.
  if ((setpgid(child, child) < 0 && errno != EACCES && errno != ESRCH) || tcsetpgrp(STDIN_FILENO, child) < 0) kill(child, SIGKILL);
  int status = 0;
  int code = 8;
  while (waitpid(child, &status, 0) < 0) if (errno != EINTR) goto report;
  code = WIFEXITED(status) ? WEXITSTATUS(status) : 128 + WTERMSIG(status);
report:;
  // One bounded, private control marker; Node strips it before output/history.
  // No status file, filesystem watcher or disk capacity is required. Even if
  // notification I/O fails, retain the SID anchor for explicit host cleanup.
  char data[256];
  int length = snprintf(data, sizeof data, "\033]777;pi-terminal-exit;%s;%d\007", argv[2], code);
  if (length > 0 && length < (int)sizeof data) {
    int offset = 0;
    while (offset < length) {
      ssize_t written = write(STDOUT_FILENO, data + offset, (size_t)(length - offset));
      if (written < 0 && errno == EINTR) continue;
      if (written <= 0) break;
      offset += (int)written;
    }
  }
  for (;;) pause();
}
