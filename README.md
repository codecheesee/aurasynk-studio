# AuraSynk Studio

Play a 12-second track in a virtual listening room. Switch between Concert, Chill, Neon and Natural to hear the same passage and see how each Look changes the lighting. Its three lighting channels use the output of the Windows studio’s Moment renderer. [Try the room](https://codecheesee.github.io/aurasynk-studio/)

Choose **Save Moment** under a Look to download its recipe. In AuraSynk for Windows, open **Looks → Import Moment → Save to library**. On-screen previews work without bulbs. To sync your own music to a room, the Windows app uses a local connection to a compatible Tuya Local 3.3 RGB fixture. [Windows setup and fixture guide](https://codecheesee.github.io/aurasynk-studio/guide.html)

The Windows beta is an unsigned portable ZIP for Windows 11 x64. Release notes include its SHA-256, WebView2 prerequisite, and extraction instructions. [Download the Windows beta](https://github.com/codecheesee/aurasynk-studio/releases/tag/v2.2.0-beta.1)

## Run the browser trial locally

From a checkout of this public repository, run `npx --yes http-server@14.1.1 . -a 127.0.0.1 -p 8000 -c-1` and open [the local trial](http://127.0.0.1:8000/). The room, demo music, fonts, and all four recipes are included. You can download the recipes even with JavaScript disabled.

The project site has no account system or application analytics. GitHub hosts the site and handles its HTTP requests. Reports submitted through Issues are public. [Share trial feedback](https://github.com/codecheesee/aurasynk-studio/issues/new?template=trial-feedback.yml)
