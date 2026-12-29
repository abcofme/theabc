// Один непрерывный шов снизу вверх. В соседних рядах игла меняет направление.
export const stitches = [];
[1, 3, 5, 7, 9, 11, 13, 15, 15, 15, 15, 13, 11].forEach((width, row) => {
  const edge = (width - 1) / 2;
  for (let i = -edge; i <= edge; i++) {
    if (row > 10 && Math.abs(i) < row - 10) continue;
    stitches.push([(row % 2 ? -i : i) * 0.101, row * 0.1 - 0.649]);
  }
});
