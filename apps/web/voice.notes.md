The Voice is a free package for web apps. It adds one button that lets people ask what a site is, or say what they want done, and it does the clicking and typing for them on the page.

It is for developers who want their app to be usable by talking or typing instead of hunting through menus.

It costs nothing and is open source under the MIT licence. It runs on your own Groq API key, which is free to get, so the only cost is what you use beyond Groq's free limit.

To install it, run one command: npx usethevoice init. Run it in the frontend folder, next to its package.json, not in the backend. At the top of a repo with several projects, it finds the app by itself. It shows every file it will change and asks first.

It works with React, Vue and Svelte on Vite, the Next.js App Router, SvelteKit and Nuxt. Astro, Remix and other setups need a few lines by hand. A plain HTML site with no build step isn't supported.

The docs are at usethevoice.pages.dev/docs, and the same talk button is there too. Coding agents can learn to set it up with: npx usethevoice skill

Privacy: your source code never goes to an AI. A parser on your own machine reads it and writes a plain file listing your screens and buttons. At run time, only the few parts of the page that matter for a request are sent. Emails, phone numbers and card numbers are swapped for stand-ins first. Names are still sent, because it needs them to find the right row. Passwords, card fields and anything you mark private are never read.

Safety: it asks before it deletes, sends, pays or changes who has access. It also asks before pressing a button it doesn't recognise, unless you named it. Text on a page can't give it orders. The key stays on your server, and there are limits for each visitor and for each day.

How it works: it reads the page, picks the parts that matter inside a small budget, does one thing, then checks the page to see if it worked. If it didn't, it tries another way, and after twelve steps it stops and says so.

It can't upload files, drag things around, draw on a canvas, or press a button that isn't on the page. It can open pages, press buttons, fill in forms and scroll to a section by name.

To talk to it, hold Alt+V (Option+V on a Mac) and let go to send, or tap it to start and tap again to stop. The yellow button does the same with a click. There is also a hands-free mode for people who can't use a key or a mouse: switch it on in the panel, say "hey voice" to start and "that's it" to send. It's off by default and works on a computer in a recent Chrome, Edge or Firefox. It listens for the phrase on the device, and only the request itself is sent.

The page makes small sounds. The speaker button at the top mutes them.

The page has a small list called The cat's list. It is a working demo. You can ask to add something to it, tick something off, or remove something.

How well it works: it did 49 of 50 tasks in three real apps, each task run once. On the two backup models it did 44. The first version did 6 of 49. In the results, every sleeping cat is a finished task and the one sitting up is the one it got wrong.

The cat is asleep. Asking to wake the cat up works.

The code is on GitHub.
