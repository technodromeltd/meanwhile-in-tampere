// What nobody can see from the start point waits here until the start page is ready, so that it does not take the
// connection from what the start needs: `await opened` before the download. main.js calls open().
let go
export const opened = new Promise((r) => (go = r))
export const open = () => go()
