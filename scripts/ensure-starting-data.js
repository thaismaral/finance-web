// The app's first data (your real numbers) lives in src/data/startingData.json.
// That file stays only on your computer (it is in .gitignore, so it never goes to GitHub).
// If it doesn't exist (for example, in a fresh copy from GitHub), this creates an empty one,
// so the app still builds and starts with no data.
const fs = require('fs');
const path = require('path');

const folder = path.join(__dirname, '..', 'src', 'data');
const target = path.join(folder, 'startingData.json');
const example = path.join(folder, 'startingData.example.json');

if (!fs.existsSync(target)) {
  fs.copyFileSync(example, target);
  console.log('Created src/data/startingData.json (empty). Put your starting data there if you want.');
}
