import React, { useEffect } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Reanimated, {
  Easing,
  SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { G, Path } from "react-native-svg";
import { BreathingPhase } from "@/constants/BreathingProtocols";

const BOX = 380; // drawing square centred on the head; fits the whole fish in any pose
const LENGTH = 165;
const N = 24; // spine samples
// how hard the tail works at each stage: sweep in px, beats in radians per second
const EFFORT: Record<BreathingPhase, { sweep: number; speed: number }> = {
  INHALE: { sweep: 13, speed: 4.5 },
  HOLD: { sweep: 8, speed: 4 },
  EXHALE: { sweep: 10, speed: 3.5 },
  REST: { sweep: 8, speed: 2.5 },
};

type Point = { x: number; y: number };

// each breath takes a slightly different route: turn radius, circle height, and how it weaves up and down
const ROUTES = [
  { r: 52, high: 0.44, up: 34, down: -28, oval: 0 },
  { r: 44, high: 0.4, up: -40, down: 34, oval: 0.45 },
  { r: 54, high: 0.47, up: 22, down: -42, oval: -0.2 },
  { r: 46, high: 0.42, up: -30, down: 24, oval: 0.25 },
];
// pace in px per second where one stage hands over to the next, so speed never steps
const PACE: Record<BreathingPhase, [number, number]> = {
  INHALE: [55, 75],
  HOLD: [75, 75],
  EXHALE: [75, 55],
  REST: [55, 55],
};
const SAMPLES = 48;

/**
 * Where the head should be, `t` (0..1) of the way along a stage's shape. The four stages join into one
 * circuit: weave up (inhale), one and a half circles ending heading down (hold), weave down (exhale), U-turn (rest).
 */
function swimPath(stage: BreathingPhase, t: number, cycle: number, width: number, height: number): Point {
  "worklet";
  const route = ROUTES[cycle % ROUTES.length];
  const before = ROUTES[(cycle + ROUTES.length - 1) % ROUTES.length];
  const cx = width / 2;
  const high = height * route.high;
  const low = height * 0.74;
  const smooth = t * t * (3 - 2 * t);
  const bulge = Math.sin(Math.PI * t) * Math.sin(Math.PI * t); // zero, and flat, at both ends
  if (stage === "INHALE") {
    // starts where the last breath's U-turn ended and drifts to this breath's circle
    return { x: cx - before.r - (route.r - before.r) * smooth + route.up * bulge, y: low + (high - low) * t };
  }
  if (stage === "EXHALE") return { x: cx + route.r + route.down * bulge, y: high + (low - high) * t };
  if (stage === "HOLD") {
    const angle = Math.PI + 3 * Math.PI * t;
    return { x: cx + route.r * Math.cos(angle), y: high + route.r * (1 + route.oval * bulge) * Math.sin(angle) };
  }
  return { x: cx + route.r * Math.cos(Math.PI * t), y: low + route.r * Math.sin(Math.PI * t) };
}

/** The head's target `elapsed` seconds into a stage: distance along the shape eases between the two paces. */
function target(stage: BreathingPhase, elapsed: number, seconds: number, cycle: number, width: number, height: number): Point {
  "worklet";
  const points = [swimPath(stage, 0, cycle, width, height)];
  const lengths = [0];
  for (let i = 1; i <= SAMPLES; i++) {
    points[i] = swimPath(stage, i / SAMPLES, cycle, width, height);
    lengths[i] = lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  const total = lengths[SAMPLES];
  const u = Math.min(1, elapsed / seconds);
  const [from, to] = PACE[stage];
  const distance =
    (u * u * u - 2 * u * u + u) * from * seconds + (3 * u * u - 2 * u * u * u) * total + (u * u * u - u * u) * to * seconds;
  let i = 1;
  while (i < SAMPLES && lengths[i] < distance) i++;
  const k = Math.max(0, Math.min(1, (distance - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1)));
  return { x: points[i - 1].x + (points[i].x - points[i - 1].x) * k, y: points[i - 1].y + (points[i].y - points[i - 1].y) * k };
}

/** A straight wake behind the head, used before the fish has swum anywhere. */
function straightTrail(head: { x: number; y: number; heading: number }): Point[] {
  "worklet";
  return [
    { x: head.x, y: head.y },
    { x: head.x - Math.cos(head.heading) * (LENGTH + 40), y: head.y - Math.sin(head.heading) * (LENGTH + 40) },
  ];
}

/** Half-width of the body from tail tip (s=0) to nose (s=1). */
function girth(s: number) {
  "worklet";
  const at = [0, 0.1, 0.25, 0.4, 0.55, 0.7, 0.82, 0.92, 1];
  const w = [0.6, 2, 5, 9.5, 13.5, 15.5, 14, 10.5, 4.5];
  let i = 0;
  while (i < at.length - 2 && s > at[i + 1]) i++;
  return w[i] + ((w[i + 1] - w[i]) * (s - at[i])) / (at[i + 1] - at[i]);
}

/**
 * Every outline of the fish for one instant. The spine follows the path the head has swum
 * (so turns travel down the body) with a wave that grows toward the tail.
 * `trail` is newest first; coordinates come out relative to the head.
 */
function shapes(trail: Point[], phase: number, sweep: number) {
  "worklet";
  const head = trail[0];
  const spine: Point[] = [];
  let seg = 1;
  let walked = 0;
  for (let i = N; i >= 0; i--) {
    const d = (1 - i / N) * LENGTH;
    let span = Math.hypot(trail[seg].x - trail[seg - 1].x, trail[seg].y - trail[seg - 1].y);
    while (walked + span < d && seg < trail.length - 1) {
      walked += span;
      seg++;
      span = Math.hypot(trail[seg].x - trail[seg - 1].x, trail[seg].y - trail[seg - 1].y);
    }
    const u = span ? (d - walked) / span : 0;
    spine[i] = {
      x: trail[seg - 1].x + (trail[seg].x - trail[seg - 1].x) * u - head.x,
      y: trail[seg - 1].y + (trail[seg].y - trail[seg - 1].y) * u - head.y,
    };
  }

  // unit tangent (toward the head) and flank normal at each sample, then the swimming wave
  const tangent: Point[] = [];
  for (let i = 0; i <= N; i++) {
    const a = spine[Math.max(0, i - 1)];
    const b = spine[Math.min(N, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    tangent[i] = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  }
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const wave = sweep * (1 - s) * (1 - s) * Math.sin(phase + s * 5.5);
    spine[i] = { x: spine[i].x - tangent[i].y * wave, y: spine[i].y + tangent[i].x * wave };
  }

  /** The point `side` px off the spine (negative is one flank, positive the other), `ahead` px forward. */
  const P = (s: number, side: number, ahead = 0) => {
    const k = Math.max(0, Math.min(N - 0.001, s * N));
    const i = Math.floor(k);
    const u = k - i;
    const t = tangent[u < 0.5 ? i : i + 1];
    const x = spine[i].x + (spine[i + 1].x - spine[i].x) * u - t.y * side + t.x * ahead;
    const y = spine[i].y + (spine[i + 1].y - spine[i].y) * u + t.x * side + t.y * ahead;
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  };

  // a lens of colour lying on the back, pushed toward one flank by `off`
  const patch = (s0: number, s1: number, off: number, size: number) => {
    let a = "";
    let b = "";
    for (let i = 0; i <= 8; i++) {
      const s = s0 + ((s1 - s0) * i) / 8;
      const w = girth(s);
      const half = Math.sqrt(Math.sin((Math.PI * i) / 8)) * size * w;
      a += `${i ? "L" : "M"}${P(s, Math.max(-w, off * w - half))} `;
      b = `L${P(s, Math.min(w, off * w + half))} ` + b;
    }
    return a + b + "Z";
  };

  let top = "";
  let bottom = "";
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    top += `${i ? "L" : "M"}${P(s, -girth(s))} `;
    bottom = `L${P(s, girth(s))} ` + bottom;
  }
  const body = `${top}C${P(1, -4, 8)} ${P(1, 4, 8)} ${P(1, girth(1))} ${bottom}Z`;

  // small triangular fins swept back, paddling gently
  const fin = (s: number, size: number, side: number) => {
    const root = girth(s) * 0.8 * side;
    const flare = size * (0.75 + Math.sin(phase * 0.7 + side) * 0.12);
    return (
      `M${P(s + 0.05, root)} Q${P(s, root + side * flare * 0.7)} ${P(s - 0.1, root + side * flare)} ` +
      `Q${P(s - 0.07, root + side * flare * 0.3)} ${P(s - 0.07, root * 0.6)} Z `
    );
  };

  let ridge = "";
  for (const side of [-0.45, 0.45]) {
    for (let i = 0; i <= 14; i++) {
      const s = 0.14 + i * 0.05;
      ridge += `${i ? "L" : "M"}${P(s, side * girth(s))} `;
    }
  }
  const eye = (side: number) => `M${P(0.93, side * 8)} l0.1 0 `;

  return {
    body,
    fins: fin(0.74, 24, -1) + fin(0.74, 24, 1) + fin(0.36, 16, -1) + fin(0.36, 16, 1),
    tail: `M${P(0.12, -2)} Q${P(0.02, -4)} ${P(0, -9, -14)} Q${P(0, 0, -3)} ${P(0, 9, -14)} Q${P(0.02, 4)} ${P(0.12, 2)} Z`,
    red: patch(0.83, 0.98, 0.05, 0.62) + patch(0.5, 0.74, -0.35, 0.75) + patch(0.2, 0.45, 0.3, 0.8),
    black: patch(0.6, 0.68, 0.55, 0.3) + patch(0.38, 0.46, -0.5, 0.32),
    ridge,
    eyes: eye(-1) + eye(1),
    barbels: `M${P(1, -3, 4)} Q${P(1, -8, 9)} ${P(1, -11, 7)} M${P(1, 3, 4)} Q${P(1, 8, 9)} ${P(1, 11, 7)}`,
  };
}

type Shapes = ReturnType<typeof shapes>;
const AnimatedPath = Reanimated.createAnimatedComponent(Path);

function Part({ shape, name, ...props }: { shape: SharedValue<Shapes>; name: keyof Shapes } & React.ComponentProps<typeof Path>) {
  const animatedProps = useAnimatedProps(() => ({ d: shape.value[name] }));
  return <AnimatedPath {...props} animatedProps={animatedProps} />;
}

/** A bubble that leaves the koi's mouth and floats up, over and over. */
function Bubble({ size, delay, x }: { size: number; delay: number; x: number }) {
  const rise = useSharedValue(0);
  useEffect(() => {
    rise.value = withRepeat(withTiming(1, { duration: 3600, easing: Easing.linear }), -1);
  }, [rise]);
  const float = useAnimatedStyle(() => {
    const t = (rise.value + delay) % 1;
    return { opacity: Math.sin(t * Math.PI), transform: [{ translateY: -90 * t }, { translateX: x + Math.sin(t * 6) * 5 }] };
  });
  return <Reanimated.View style={[styles.bubble, { width: size, height: size, borderRadius: size / 2 }, float]} />;
}

/** One koi seen from above. `moving` is false while paused or finished: it stays put and keeps finning. */
export function Koi({ stage, moving, seconds, still }: {
  stage: BreathingPhase; moving: boolean; seconds: number; still: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const start = { ...swimPath(stage, 0, 0, width, height), heading: -Math.PI / 2 };
  const elapsed = useSharedValue(0);
  const cycle = useSharedValue(0);
  const current = useSharedValue<BreathingPhase>(stage);
  const running = useSharedValue(moving);
  const trail = useSharedValue<Point[]>(straightTrail(start));
  const shape = useSharedValue<Shapes>(shapes(straightTrail(start), 0, EFFORT.REST.sweep));
  const head = useSharedValue(start);
  const phase = useSharedValue(0);
  const sweep = useSharedValue(EFFORT.REST.sweep);
  const speed = useSharedValue(EFFORT.REST.speed);
  const bubbles = useSharedValue(0);

  useEffect(() => {
    if (current.value !== stage) {
      if (stage === "INHALE") cycle.value += 1;
      elapsed.value = 0;
      current.value = stage;
    }
    running.value = moving;
    bubbles.value = withTiming(stage === "EXHALE" && moving ? 1 : 0, { duration: 900 });
  }, [stage, moving, elapsed, cycle, current, running, bubbles]);

  const frames = useFrameCallback(({ timeSincePreviousFrame }) => {
    const dt = Math.min(timeSincePreviousFrame ?? 16, 50) / 1000;
    const ease = 1 - Math.exp(-dt * 1.5);
    sweep.value += (EFFORT[current.value].sweep - sweep.value) * ease;
    speed.value += (EFFORT[current.value].speed - speed.value) * ease;
    phase.value += speed.value * dt;
    if (running.value) elapsed.value += dt;

    // the head chases its target, which takes the edge off pausing, resuming and late stage ticks
    const goal = target(current.value, elapsed.value, seconds, cycle.value, width, height);
    const last = head.value;
    const chase = 1 - Math.exp(-dt * 6);
    const at = { x: last.x + (goal.x - last.x) * chase, y: last.y + (goal.y - last.y) * chase, heading: last.heading };
    if (Math.hypot(at.x - last.x, at.y - last.y) > 0.2) at.heading = Math.atan2(at.y - last.y, at.x - last.x);

    const wake = trail.value;
    // wake[0] is the head itself; a new fixed point is dropped every few pixels
    const gap = Math.hypot(at.x - wake[1].x, at.y - wake[1].y);
    const next = [{ x: at.x, y: at.y }, ...(gap > 5 ? [{ x: at.x, y: at.y }] : []), ...wake.slice(1, 90)];
    trail.value = next;
    head.value = at;
    shape.value = shapes(next, phase.value, sweep.value);
  }, false);
  useEffect(() => {
    frames.setActive(!still);
  }, [still, frames]);

  const place = useAnimatedStyle(() => ({
    transform: [{ translateX: head.value.x - BOX / 2 }, { translateY: head.value.y - BOX / 2 }],
  }));
  const mouth = useAnimatedStyle(() => ({
    opacity: bubbles.value,
    transform: [
      { translateX: head.value.x + Math.cos(head.value.heading) * 10 },
      { translateY: head.value.y + Math.sin(head.value.heading) * 10 },
    ],
  }));

  return (
    <View style={StyleSheet.absoluteFill}>
      <Reanimated.View style={[styles.fish, place]}>
        <Svg width={BOX} height={BOX} viewBox={`${-BOX / 2} ${-BOX / 2} ${BOX} ${BOX}`}>
          {/* shadow on the pond floor */}
          <G transform="translate(10 16)" opacity={0.12}>
            <Part shape={shape} name="body" fill="#1D4E6B" />
          </G>
          <Part shape={shape} name="fins" fill="#F58A52" opacity={0.85} />
          <Part shape={shape} name="tail" fill="#F6A57C" opacity={0.8} />
          <Part shape={shape} name="barbels" fill="none" stroke="#C9836A" strokeWidth={1.2} strokeLinecap="round" />
          <Part shape={shape} name="body" fill="#FFFCF6" stroke="#D9B9A4" strokeWidth={0.8} />
          <Part shape={shape} name="red" fill="#E4572E" />
          <Part shape={shape} name="black" fill="#33302D" />
          <Part shape={shape} name="ridge" fill="none" stroke="#C97B5A" strokeWidth={1.1} strokeLinecap="round" opacity={0.45} />
          <Part shape={shape} name="eyes" fill="none" stroke="#1F1D1B" strokeWidth={4.5} strokeLinecap="round" />
        </Svg>
      </Reanimated.View>
      <Reanimated.View style={[styles.mouth, mouth]}>
        <Bubble size={11} delay={0} x={0} />
        <Bubble size={8} delay={0.33} x={13} />
        <Bubble size={6} delay={0.66} x={-8} />
      </Reanimated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fish: { position: "absolute", left: 0, top: 0, width: BOX, height: BOX },
  mouth: { position: "absolute", left: 0, top: 0 },
  bubble: { position: "absolute", borderWidth: 1.5, borderColor: "#FFFFFF", backgroundColor: "#FFFFFF66" },
});
