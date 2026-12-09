const shapes = [
  [[3, 3], [28, 3], [14, 27]],
  [[4, 4], [24, 4], [24, 11], [11, 11], [11, 26], [4, 26]],
  [[3, 14], [12, 9], [15, 3], [19, 9], [28, 14], [22, 18], [23, 27], [15, 23], [7, 27], [8, 18]],
  [[4, 4], [17, 4], [17, 10], [27, 10], [27, 18], [17, 18], [17, 27], [4, 27]],
];
const contours = Array.from({length: 24}, (_, index) => {
  const source = shapes[index % shapes.length];
  const turn = (index >> 2) % 4;
  const shift = index >= 16 ? 1 : 0;
  return source.map(([initialX, initialY]) => {
    let x = initialX, y = initialY;
    for (let t = 0; t < turn; t++) [x, y] = [31 - y, x];
    return [x + shift, y];
  });
});

export function fixture(rows) {
  if (rows === 3) return Uint8Array.of(4, 4, 4);
  const data = [];
  for (let index = 0; index < rows; index++) {
    const contour = contours[index % contours.length];
    data.push(contour.length, ...contour.flat());
  }
  return Uint8Array.from(data);
}

function referenceImage(vertices) {
  const edges = vertices.map(([x, y], i) => {
    const [endX, endY] = vertices[(i + 1) % vertices.length];
    const dx = endX - x;
    const dy = endY - y;
    let color = i % 3;
    if (i === vertices.length - 1 && color === 0) color = 1;
    return {x, y, endX, endY, dx, dy, lengthSquared: dx ** 2 + dy ** 2, channels: [3, 6, 5][color]};
  });
  const pixels = [];
  for (let row = 0; row < 32; row++) {
    for (let col = 0; col < 32; col++) {
      const x = col + 0.5, y = row + 0.5;
      const candidates = edges.map(edge => {
        const u = x - edge.x;
        const v = y - edge.y;
        const signedDoubleArea = edge.dx * v - edge.dy * u;
        const projection = u * edge.dx + v * edge.dy;
        const perpendicularSquared = signedDoubleArea ** 2;
        let squared = perpendicularSquared;
        let divisor = edge.lengthSquared;
        if (projection <= 0 || projection >= edge.lengthSquared) {
          const ax = projection <= 0 ? edge.x : edge.endX;
          const ay = projection <= 0 ? edge.y : edge.endY;
          squared = (x - ax) ** 2 + (y - ay) ** 2;
          divisor = 1;
        }
        return {edge, squared, divisor, perpendicularSquared, signedDoubleArea};
      });
      for (let channel = 0; channel < 3; channel++) {
        const eligible = candidates.filter(sample => sample.edge.channels & (1 << channel));
        eligible.sort((a, b) => a.squared * b.divisor - b.squared * a.divisor
          || b.perpendicularSquared * a.edge.lengthSquared - a.perpendicularSquared * b.edge.lengthSquared);
        const {edge, signedDoubleArea} = eligible[0];
        const magnitude = Math.floor(16 * Math.abs(signedDoubleArea) / Math.sqrt(edge.lengthSquared) + 1e-10);
        pixels.push(Math.max(0, Math.min(255, 128 + Math.sign(signedDoubleArea) * magnitude)));
      }
    }
  }
  return pixels;
}

const images = contours.map(referenceImage);
export function expected(rows, seed) {
  if (rows === 3) return 1000003;
  let digest = (17 * 131 + seed) % 1000003;
  for (let index = 0; index < rows; index++) {
    for (const byte of images[index % images.length]) digest = (digest * 131 + byte) % 1000003;
  }
  return digest;
}