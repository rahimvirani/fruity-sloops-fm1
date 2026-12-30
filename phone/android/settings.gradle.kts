// SPDX-License-Identifier: GPL-3.0-only
pluginManagement { repositories { google(); mavenCentral() } }
dependencyResolutionManagement { repositories { google(); mavenCentral() } }
rootProject.name = "FruitySloops"
include(":fm1")                                                 // (the tests' FM-1, not a part of the app)
project(":fm1").projectDir = file("../../tools/dev/android-fm1")
