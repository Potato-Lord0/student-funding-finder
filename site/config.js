/* Your GitHub repository, as "name/repository". On GitHub Pages it is worked out from the address. */
const REPO = (() => { const u = location.hostname.match(/^([\w-]+)\.github\.io$/), p = location.pathname.split('/').filter(Boolean)[0]; return u && p ? u[1] + '/' + p : ''; })();
