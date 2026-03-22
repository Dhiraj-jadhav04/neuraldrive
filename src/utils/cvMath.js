export const calculateEAR = (landmarks, eyeIndices) => {
  const pts = eyeIndices.map(idx => landmarks[idx]);
  
  const v1 = Math.hypot(pts[1].x - pts[5].x, pts[1].y - pts[5].y);
  const v2 = Math.hypot(pts[2].x - pts[4].x, pts[2].y - pts[4].y);
  const h1 = Math.hypot(pts[0].x - pts[3].x, pts[0].y - pts[3].y);
  
  return (v1 + v2) / (2.0 * h1);
};

export const calculateMAR = (landmarks, vIndices, hIndices) => {
  const vPts = vIndices.map(idx => landmarks[idx]);
  const hPts = hIndices.map(idx => landmarks[idx]);
  
  const vertical = Math.hypot(vPts[0].x - vPts[1].x, vPts[0].y - vPts[1].y);
  const horizontal = Math.hypot(hPts[0].x - hPts[1].x, hPts[0].y - hPts[1].y);
  
  return vertical / (horizontal + 1e-6);
};

export const MOUTH_V = [13, 14];
export const MOUTH_H = [78, 308];
export const L_EYE = [33, 160, 158, 133, 153, 144];
export const R_EYE = [362, 385, 387, 263, 373, 380];
export const FOREHEAD = 10;
