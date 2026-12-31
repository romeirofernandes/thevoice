import { paintMeadow, type Painter, type Place, type Size, type Target, type Turf } from "./meadow.js";

export type Order =
  | { canvas: OffscreenCanvas; place?: Place }
  | { size: Size }
  | { set: Partial<Target> }
  | { point: [number, number] }
  | { run: [boolean, boolean] }
  | { turf: true };
export type Reply = { ready: true } | { turf: Turf };
const page = self as unknown as {
  postMessage(reply: Reply, move?: Transferable[]): void;
  onmessage: (event: MessageEvent<Order>) => void;
};
let painter: Painter | undefined;
page.onmessage = async ({ data }) => {
  if ("canvas" in data) painter = paintMeadow(data.canvas, () => page.postMessage({ ready: true }), data.place);
  else if ("size" in data) painter!.size(data.size);
  else if ("set" in data) painter!.set(data.set);
  else if ("point" in data) painter!.point(...data.point);
  else if ("run" in data) painter!.run(...data.run);
  else {
    const turf = painter?.turf();
    if (!turf) return;
    const [ground, ...sprites] = await Promise.all(
      [turf.ground, ...turf.sprites].map(one => createImageBitmap(one as OffscreenCanvas)),
    );
    page.postMessage({ turf: { ...turf, ground, sprites } }, [ground, ...sprites]);
  }
};
