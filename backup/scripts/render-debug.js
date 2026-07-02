const { PNG } = require('pngjs');
const fs = require('fs');
const path = require('path');

// Load compiled MazeGenerator (make sure tsc has been run to /tmp/maze-test)
const MG_PATH = '/tmp/maze-test/MazeGenerator.js';
if (!fs.existsSync(MG_PATH)) {
  console.error('Compiled MazeGenerator not found at', MG_PATH);
  process.exit(1);
}
const { MazeGenerator } = require(MG_PATH);

function drawMazeToPNG(maze, cellSize, outPath, debug=true) {
  const height = maze.length;
  const width = maze[0].length;
  const imgW = width * cellSize;
  const imgH = height * cellSize;

  const png = new PNG({ width: imgW, height: imgH });
  const data = png.data;

  function putPixel(x, y, r, g, b, a=255) {
    if (x < 0 || x >= imgW || y < 0 || y >= imgH) return;
    const idx = (y * imgW + x) << 2;
    data[idx] = r; data[idx+1] = g; data[idx+2] = b; data[idx+3] = a;
  }

  function fillRect(x,y,w,h,r,g,b,a=255){
    for(let yy=y; yy<y+h; yy++){
      for(let xx=x; xx<x+w; xx++) putPixel(xx,yy,r,g,b,a);
    }
  }

  // Colors
  const wallColor = [110,110,110];
  const pathColor = [80,80,80];
  const corridorColor = [150,180,90];

  const wt = Math.max(6, Math.floor(cellSize * 0.18));

  // First fill with path or wall blocks
  for (let y=0;y<height;y++){
    for (let x=0;x<width;x++){
      const cell = maze[y][x];
      const px = x*cellSize;
      const py = y*cellSize;
      const isWallBlock = cell.walls.top && cell.walls.right && cell.walls.bottom && cell.walls.left;
      if (isWallBlock) fillRect(px,py,cellSize,cellSize, ...wallColor);
      else fillRect(px,py,cellSize,cellSize, ...pathColor);
    }
  }

  // Draw corridors texture (simple checker) for cells that are not fully walls
  for (let y=0;y<height;y++){
    for (let x=0;x<width;x++){
      const cell = maze[y][x];
      const px = x*cellSize;
      const py = y*cellSize;
      const isWallBlock = cell.walls.top && cell.walls.right && cell.walls.bottom && cell.walls.left;
      if (!isWallBlock) {
        // draw greenish checker
        for(let yy=0; yy<cellSize; yy++){
          for(let xx=0; xx<cellSize; xx++){
            const shade = ((Math.floor(xx/ (cellSize/2)) + Math.floor(yy/(cellSize/2))) % 2) === 0;
            const base = shade ? 160 : 135;
            // blend a bit
            const idx = ((py+yy)*imgW + (px+xx))<<2;
            data[idx] = Math.floor((data[idx]*0.3) + (base*0.7));
            data[idx+1] = Math.floor((data[idx+1]*0.3) + ((base+20)*0.7));
            data[idx+2] = Math.floor((data[idx+2]*0.3) + ((base-60)*0.7));
            data[idx+3] = 255;
          }
        }
      }
    }
  }

  // Draw walls on right/bottom as in renderer
  for (let y=0;y<height;y++){
    for (let x=0;x<width;x++){
      const cell = maze[y][x];
      const px = x*cellSize;
      const py = y*cellSize;
      if (cell.walls.right) fillRect(px+cellSize-wt, py, wt, cellSize, 40,40,40);
      if (cell.walls.bottom) fillRect(px, py+cellSize-wt, cellSize, wt, 40,40,40);
    }
  }

  // Debug overlay small corners
  if (debug) {
    for (let y=0;y<height;y++){
      for (let x=0;x<width;x++){
        const cell = maze[y][x];
        const px = x*cellSize;
        const py = y*cellSize;
        const ds = Math.max(6, Math.floor(cellSize * 0.12));
        if (cell.walls.top) fillRect(px, py, ds, ds, 255,0,0,200);
        if (cell.walls.left) fillRect(px, py, ds, ds, 0,0,255,200);
        if (cell.walls.right) fillRect(px+cellSize-ds, py, ds, ds, 255,255,0,200);
        if (cell.walls.bottom) fillRect(px, py+cellSize-ds, ds, ds, 0,255,255,200);
      }
    }
  }

  const ws = fs.createWriteStream(outPath);
  png.pack().pipe(ws);
  ws.on('finish', ()=> console.log('Saved', outPath));
}

function runSeeds(seeds, outDir, baseWidth=15, baseHeight=15, cellSize=40){
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  seeds.forEach(seed => {
    // requested sizes are baseWidth/baseHeight; generator expects internal = +2; we compiled generator earlier using internal sizes in run
    const gen = new MazeGenerator({ width: baseWidth + 2, height: baseHeight + 2, seed, perfectMode: false });
    const maze = gen.generate();
    const outPath = path.join(outDir, `debug_seed_${seed}.png`);
    drawMazeToPNG(maze, cellSize, outPath, true);
  });
}

const seeds = process.argv.slice(2).map(s=>parseInt(s,10)).filter(Boolean);
if (seeds.length === 0) seeds.push(101,202,303);
runSeeds(seeds, path.join(__dirname,'..','bug_img'), 15, 15, 48);
