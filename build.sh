npx esbuild src/main.js --bundle --minify --format=iife --target=es2020 --legal-comments=none --outfile=b.js --log-level=warning && node -e '
const fs=require("fs");const b=fs.readFileSync("b.js","utf8").replace(/<\/script/gi,"<\\/script");
fs.writeFileSync("index.html",fs.readFileSync("src/index.html","utf8").replace("/*BUNDLE*/",()=>b))' && ls -la index.html
