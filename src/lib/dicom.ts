import dicomParser from "dicom-parser";

export const isDicom = (bytes: Uint8Array) => bytes.length > 132 && String.fromCharCode(...bytes.slice(128, 132)) === "DICM";

const UNCOMPRESSED = ["1.2.840.10008.1.2", "1.2.840.10008.1.2.1"];

/** Reads the first frame of an uncompressed grayscale DICOM file, using the window saved in it. */
export function readDicom(bytes: Uint8Array) {
  const set = dicomParser.parseDicom(bytes);
  if (!UNCOMPRESSED.includes(set.string("x00020010") ?? UNCOMPRESSED[0])) {
    throw new Error("This DICOM file is compressed. Export it as uncompressed DICOM, PNG or JPEG and try again.");
  }
  const width = set.uint16("x00280011") ?? 0;
  const height = set.uint16("x00280010") ?? 0;
  const bits = set.uint16("x00280100");
  const pixels = set.elements.x7fe00010;
  if (!width || !height || !pixels || (set.uint16("x00280002") ?? 1) !== 1 || (bits !== 8 && bits !== 16)) {
    throw new Error("This DICOM file has no grayscale image that can be read.");
  }

  const signed = set.uint16("x00280103") === 1;
  const slope = set.floatString("x00281053") ?? 1;
  const intercept = set.floatString("x00281052") ?? 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset + pixels.dataOffset, pixels.length);
  if (pixels.length < (width * height * bits) / 8) throw new Error("This DICOM file is cut short.");
  const values = new Float32Array(width * height);
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const raw = bits === 8 ? view.getUint8(i) : signed ? view.getInt16(i * 2, true) : view.getUint16(i * 2, true);
    values[i] = raw * slope + intercept;
    min = Math.min(min, values[i]);
    max = Math.max(max, values[i]);
  }

  const windowWidth = set.floatString("x00281051");
  const windowCenter = set.floatString("x00281050");
  if (windowWidth && windowCenter !== undefined) [min, max] = [windowCenter - windowWidth / 2, windowCenter + windowWidth / 2];
  const flip = set.string("x00280004")?.trim() === "MONOCHROME1";
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < values.length; i++) {
    const v = ((values[i] - min) / (max - min || 1)) * 255;
    data.fill(flip ? 255 - v : v, i * 4, i * 4 + 3);
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}
