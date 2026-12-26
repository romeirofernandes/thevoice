The Voice is a free package for React apps. It adds one button that lets people ask what a site is, or say what they want done, and it does the clicking and typing for them on the page.

It is for developers who want their app to be usable by talking or typing instead of hunting through menus.

It costs nothing and is open source under the MIT licence. It runs on your own Groq API key, which is free to get, so the only cost is what you use beyond Groq's free limit.

To install it, run one command inside a Vite or Next.js project: npx https://usethevoice.pages.dev/i init. It shows every file it will change and asks first.

It works with React 18 or newer, on Vite and on the Next.js App Router. Other setups need a few lines by hand.

Privacy: your source code never goes to an AI. A parser on your own machine reads it and writes a plain file listing your screens and buttons. At run time, only the few parts of the page that matter for a request are sent. Passwords, card fields and anything you mark private are never read.

Safety: it asks before it deletes, sends, pays or changes who has access. Text on a page can't give it orders. The key stays on your server, and there are limits for each visitor and for each day.

How it works: it reads the page, picks the parts that matter inside a small budget, does one thing, then checks the page to see if it worked. If it didn't, it tries another way, and after twelve steps it stops and says so.

It can't upload files, drag things around, draw on a canvas, or press a button that isn't on the page.

The page has a small list called The cat's list. It is a working demo. You can ask to add something to it, tick something off, or remove something.

The cat is asleep. Asking to wake the cat up works.

It was made by Romeiro. The code is on GitHub.
