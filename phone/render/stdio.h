/* SPDX-License-Identifier: GPL-3.0-only
 * (engine/sample.c names a PC's files for its tests: never called here, left out when linked) */
#pragma once
#include <stddef.h>
typedef struct FILE FILE;
FILE *fopen(const char *p, const char *m);
size_t fread(void *d, size_t s, size_t n, FILE *f);
int fclose(FILE *f);
