"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

/*
 * Polaroid Line Carousel — instant photos pegged to a sagging string. Drag the
 * line (or use the arrows) and the prints slide along it, swinging on their
 * pegs with the speed you give them and settling back with a little
 * overshoot; even at rest they sway in a light breeze. The one in the middle
 * is the one you're looking at.
 *
 * Drag, click a print, ←/→ and autoplay. Slides without an `image` get a
 * painted landscape, so it works with no assets at all.
 */

export type LandPalette = "dawn" | "alpine" | "dusk" | "mist"

export type Slide = {
  id?: string
  image?: string
  title?: string
  caption?: string
  alt?: string
  /** Optional Tailwind object-position class (e.g. "object-[50%_22%]") for image framing. */
  objectPositionClass?: string
  /** Palette and seed of the painted landscape used when `image` is empty. */
  palette?: LandPalette
  seed?: number
}

export type PolaroidLineCarouselProps = {
  slides?: Slide[]
  /** Any CSS length. Default 100svh. */
  height?: number | string
  /** Width of a print in px (it shrinks on narrow screens). */
  cardWidth?: number
  /** How far the string sags in the middle, px. */
  sag?: number
  /** How much the prints swing; 0 holds them still. */
  swing?: number
  /** ms per print; 0 turns autoplay off. It waits while someone is interacting. */
  autoplay?: number
  /** Continuously loop prints around the clothesline. Defaults to true. */
  loop?: boolean
  /** Colour of the string and pegs. */
  string?: string
  background?: string
  ink?: string
  onChange?: (index: number) => void
  /** Called when the user clicks the already-centered active print without dragging. */
  onActiveSlideClick?: (index: number) => void
  /** Optional extra controls rendered in the bottom bar next to the counter. */
  barExtra?: React.ReactNode
  /** Optional custom aria-label for the active print click cue. */
  className?: string
  style?: React.CSSProperties
  ariaLabel?: string
}

// #region logic
export function wrap(i: number, n: number): number {
  return n ? ((i % n) + n) % n : 0
}

export function clamp(v: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, v))
}

/** Height of a string sagging by `sag` between (0, y0) and (w, y0), at x. */
export function stringY(x: number, w: number, y0: number, sag: number): number {
  const t = clamp(x / w, 0, 1)
  return y0 + 4 * sag * t * (1 - t)
}

/** One step of a critically damped spring toward target. */
export function springStep(x: number, v: number, target: number, dt: number, k = 70): [number, number] {
  const c = 2 * Math.sqrt(k)
  const nv = v + (k * (target - x) - c * v) * dt
  return [x + nv * dt, nv]
}

/** One step of a print's swing. lineVel is the prints' on-screen speed (px/s, + = moving right); a print lags behind the motion, is pulled back by gravity and damped. */
export function swingStep(a: number, w: number, lineVel: number, dt: number, gain: number): [number, number] {
  const nw = w + (-38 * a - 4.2 * w + lineVel * 0.0034 * gain) * dt
  return [clamp(a + nw * dt, -0.6, 0.6), nw]
}

/** Index of the print nearest the centre for a line offset. */
export function nearestAt(off: number, spacing: number, n: number): number {
  return clamp(Math.round(off / spacing), 0, Math.max(0, n - 1))
}

/** Shortest signed distance from `center` to index `i` on a loop of length `n`. */
export function wrappedDelta(i: number, center: number, n: number): number {
  if (n <= 0) return 0
  const raw = (((i - center) % n) + n) % n
  return raw > n / 2 ? raw - n : raw
}

export function pad2(n: number): string {
  return n < 10 ? "0" + n : String(n)
}
// #endregion logic

/* ------------------------------------------------------- painted images */

const PALETTES = {
  dawn: { top: "#e7b7a5", bottom: "#f8e8d6", sun: "#fff4df", far: "#d2b2bb", near: "#3a2a3b", mist: "255,240,232" },
  alpine: { top: "#7ea5c8", bottom: "#e3ecf2", sun: "#ffffff", far: "#a9bfd0", near: "#1c3044", mist: "236,244,250" },
  dusk: { top: "#2a2450", bottom: "#ef8d60", sun: "#ffd9a6", far: "#93607c", near: "#18121f", mist: "255,196,160" },
  mist: { top: "#c4d0cb", bottom: "#eef1ec", sun: "#ffffff", far: "#aebcb5", near: "#2c3a33", mist: "246,248,245" },
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hexRgb(h: string): [number, number, number] {
  const v = parseInt(h.replace("#", ""), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

function mixRgb(a: string, b: string, t: number): string {
  const A = hexRgb(a)
  const B = hexRgb(b)
  return "rgb(" + A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",") + ")"
}

// A layered-ridge landscape: sky, a low sun, five ridges fading into haze with
// mist between them, a tree line on the nearest, film grain. Painted once.
function paintLandscape(seed: number, palette: LandPalette, w = 1600, h = 1000): string {
  if (typeof document === "undefined") return ""
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  const g = c.getContext("2d")
  if (!g) return ""
  const P = PALETTES[palette] ?? PALETTES.dawn
  const r = mulberry32(seed * 104729 + 7)

  const sky = g.createLinearGradient(0, 0, 0, h * 0.72)
  sky.addColorStop(0, P.top)
  sky.addColorStop(1, P.bottom)
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  const sx = w * (0.22 + r() * 0.56)
  const sy = h * (0.26 + r() * 0.16)
  const halo = g.createRadialGradient(sx, sy, 0, sx, sy, w * 0.45)
  halo.addColorStop(0, "rgba(" + hexRgb(P.sun).join(",") + ",.85)")
  halo.addColorStop(0.08, "rgba(" + hexRgb(P.sun).join(",") + ",.55)")
  halo.addColorStop(1, "rgba(" + hexRgb(P.sun).join(",") + ",0)")
  g.fillStyle = halo
  g.fillRect(0, 0, w, h)
  g.fillStyle = P.sun
  g.beginPath()
  g.arc(sx, sy, h * 0.045, 0, Math.PI * 2)
  g.fill()

  const layers = 5
  for (let L = 0; L < layers; L++) {
    const k = L / (layers - 1)
    const base = h * (0.42 + k * 0.4)
    const amp = h * (0.07 + k * 0.1)
    const ph = [r(), r(), r(), r()].map((v) => v * Math.PI * 2)
    const fr = [1.3 + r(), 3.1 + r() * 2, 7 + r() * 4, 17 + r() * 8]
    const ridge = (x: number) => {
      const u = x / w
      return (
        base -
        amp *
          (0.55 * Math.sin(u * fr[0] + ph[0]) +
            0.28 * Math.sin(u * fr[1] + ph[1]) +
            0.12 * Math.abs(Math.sin(u * fr[2] + ph[2])) +
            0.05 * Math.sin(u * fr[3] + ph[3]))
      )
    }
    const mist = g.createLinearGradient(0, base - amp * 1.4, 0, base + amp * 0.4)
    mist.addColorStop(0, "rgba(" + P.mist + ",0)")
    mist.addColorStop(1, "rgba(" + P.mist + "," + (0.55 - k * 0.35).toFixed(2) + ")")
    g.fillStyle = mist
    g.fillRect(0, base - amp * 1.4, w, amp * 1.8)
    const body = g.createLinearGradient(0, base - amp, 0, h)
    body.addColorStop(0, mixRgb(P.far, P.near, Math.pow(k, 1.3)))
    body.addColorStop(1, mixRgb(P.far, P.near, Math.min(1, Math.pow(k, 1.3) + 0.18)))
    g.fillStyle = body
    g.beginPath()
    g.moveTo(0, h)
    for (let x = 0; x <= w; x += 6) g.lineTo(x, ridge(x))
    g.lineTo(w, h)
    g.closePath()
    g.fill()
    if (L >= layers - 2) {
      g.fillStyle = mixRgb(P.far, P.near, Math.min(1, Math.pow(k, 1.3) + 0.08))
      for (let x = 0; x < w; x += 7 + r() * 9) {
        if (r() < 0.35) continue
        const y = ridge(x) + 2
        const th = h * (0.025 + r() * 0.035) * (0.6 + k)
        const tw = th * 0.32
        g.beginPath()
        g.moveTo(x, y - th)
        g.lineTo(x + tw, y)
        g.lineTo(x - tw, y)
        g.closePath()
        g.fill()
      }
    }
  }

  const vig = g.createRadialGradient(w / 2, h * 0.45, h * 0.3, w / 2, h / 2, w * 0.78)
  vig.addColorStop(0, "rgba(0,0,0,0)")
  vig.addColorStop(1, "rgba(0,0,0,.32)")
  g.fillStyle = vig
  g.fillRect(0, 0, w, h)
  const grain = g.getImageData(0, 0, w, h)
  const d = grain.data
  for (let i = 0; i < d.length; i += 4) {
    const v = (r() - 0.5) * 14
    d[i] += v
    d[i + 1] += v
    d[i + 2] += v
  }
  g.putImageData(grain, 0, 0)
  return c.toDataURL("image/jpeg", 0.88)
}

const DEFAULT_SLIDES: Slide[] = [
  { title: "First Light", caption: "Haze lifting off the eastern ridges.", palette: "dawn", seed: 3 },
  { title: "High Pass", caption: "Cold air, clear to the far range.", palette: "alpine", seed: 8 },
  { title: "Ember Hour", caption: "The last of the sun on the valley floor.", palette: "dusk", seed: 14 },
  { title: "Still Valley", caption: "Morning mist that never quite lifts.", palette: "mist", seed: 21 },
  { title: "Rose Ridge", caption: "Five ridges, one long exhale.", palette: "dawn", seed: 34 },
  { title: "Blue Hour", caption: "Pines going dark against the snow.", palette: "alpine", seed: 55 },
]

// Every slide as an image URL; slides without one are painted after mount.
function useSlideImages(slides: Slide[]): string[] {
  const key = slides.map((s) => s.image || (s.palette || "dawn") + ":" + (s.seed ?? 1)).join("|")
  const [painted, setPainted] = React.useState(() => slides.map(() => ""))
  React.useEffect(() => {
    setPainted(slides.map((s, i) => (s.image ? "" : paintLandscape(s.seed ?? i + 1, s.palette || "dawn"))))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return slides.map((s, i) => s.image || painted[i] || "")
}

const PL_CSS = [
  ".pl-root{position:relative;width:100%;overflow:hidden;background:var(--pl-bg);color:var(--pl-ink);user-select:none;-webkit-user-select:none;touch-action:pan-y;outline:none;cursor:grab}",
  ".pl-root[data-drag='1']{cursor:grabbing}",
  ".pl-root:focus-visible{box-shadow:inset 0 0 0 2px var(--pl-ink)}",
  ".pl-string{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:visible}",
  ".pl-card{position:absolute;left:0;top:0;width:var(--pl-cw);transform-origin:50% 0;will-change:transform;cursor:pointer}",
  ".pl-root[data-drag='1'] .pl-card{cursor:grabbing}",
  ".pl-print{margin-top:10px;background:#fbfaf7;padding:10px 10px 0;box-shadow:0 1px 2px rgba(0,0,0,.14),0 18px 30px -16px rgba(0,0,0,.42);transition:transform .5s cubic-bezier(.2,.7,.2,1),filter .5s ease}",
  ".pl-card[data-on='0'] .pl-print{transform:scale(.9);filter:saturate(.72) brightness(.95)}",
  ".pl-shot{position:relative;aspect-ratio:1;overflow:hidden;background:#d9d5cc}",
  ".pl-shot img{position:absolute;inset:0;width:100%;height:100%;max-width:none;object-fit:cover;display:block;pointer-events:none}",
  ".pl-note{height:44px;display:flex;align-items:center;justify-content:center;padding:0 6px;font:italic 400 15px/1.1 ui-serif,Georgia,'Times New Roman',serif;color:#3b3833;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
  ".pl-peg{position:absolute;left:50%;top:0;width:10px;height:26px;margin-left:-5px;border-radius:2px;background:linear-gradient(90deg,#c9a67a,#e3c9a1 45%,#b8915f);box-shadow:0 2px 3px rgba(0,0,0,.28)}",
  ".pl-peg::after{content:'';position:absolute;left:4px;top:8px;width:2px;height:7px;background:rgba(80,60,30,.45);border-radius:1px}",
  ".pl-bar{position:absolute;left:clamp(12px,3vw,32px);right:clamp(12px,3vw,32px);bottom:clamp(14px,3vh,26px);display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;cursor:default;z-index:20}",
  ".pl-cap{flex:1 1 180px;min-width:0;overflow:hidden;padding-bottom:.1em}",
  ".pl-cap>*{display:block;animation:pl-in .55s cubic-bezier(.2,.8,.2,1) both}",
  ".pl-title{font:500 clamp(17px,2vw,22px)/1.18 ui-serif,Georgia,'Times New Roman',serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
  ".pl-sub{margin-top:3px;font:400 12.5px/1.38 ui-sans-serif,system-ui,sans-serif;color:var(--pl-muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}",
  ".pl-actions{display:flex;align-items:center;gap:8px;margin-left:auto}",
  ".pl-count{font:500 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em;color:var(--pl-muted);white-space:nowrap}",
  ".pl-count b{color:var(--pl-ink);font-weight:500}",
  ".pl-btn{appearance:none;width:36px;height:36px;border-radius:50%;border:1px solid var(--pl-line);background:transparent;color:inherit;display:grid;place-items:center;cursor:pointer;transition:background .2s ease,color .2s ease,border-color .2s ease}",
  ".pl-btn:hover{background:var(--pl-ink);color:var(--pl-hover-ink);border-color:var(--pl-ink)}",
  ".pl-btn:disabled{opacity:.38;cursor:default}",
  ".pl-btn:disabled:hover{background:transparent;color:inherit;border-color:var(--pl-line)}",
  ".pl-btn:focus-visible{outline:2px solid var(--pl-ink);outline-offset:2px}",
  ".pl-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}",
  "@keyframes pl-in{from{transform:translateY(100%);opacity:0}to{transform:none;opacity:1}}",
  "@media (prefers-reduced-motion:reduce){.pl-cap>*{animation:none}.pl-print{transition:none}}",
].join("\n")

export default function PolaroidLineCarousel({
  slides = DEFAULT_SLIDES,
  height = "100svh",
  cardWidth = 300,
  sag = 46,
  swing = 1,
  autoplay = 4500,
  loop = true,
  string = "#8a7f72",
  background = "var(--color-background, #efece6)",
  ink = "var(--color-foreground, #161513)",
  onChange,
  onActiveSlideClick,
  barExtra,
  className,
  style,
  ariaLabel = "Image carousel",
}: PolaroidLineCarouselProps) {
  const n = slides.length
  const slidesIdentity = slides.map((s, i) => s.id || s.image || s.title || String(i)).join("|")
  const srcs = useSlideImages(slides)
  const [active, setActive] = React.useState(0)
  const [dragging, setDragging] = React.useState(false)
  const [size, setSize] = React.useState({ w: 960, h: 520, cw: Math.min(cardWidth, 260) })
  const rootRef = React.useRef<HTMLDivElement | null>(null)
  const pathRef = React.useRef<SVGPathElement | null>(null)
  const cards = React.useRef<(HTMLDivElement | null)[]>([])
  const sim = React.useRef({ off: 0, vel: 0, target: 0, a: [] as number[], w: [] as number[] })
  const drag = React.useRef<null | { x: number; off: number; lx: number; lt: number; v: number; moved: boolean }>(null)
  const lastTouch = React.useRef(0)
  const activeRef = React.useRef(0)
  const opts = React.useRef({ sag, swing })
  opts.current = { sag, swing }

  const isVisualLoop = loop && n >= 3
  const spacing = size.cw * 1.08
  const rawStepRef = React.useRef(0)

  const goTo = React.useCallback(
    (i: number) => {
      if (n === 0) return
      if (isVisualLoop) {
        const currentRaw = Math.round(sim.current.target / spacing)
        const currentWrapped = wrap(currentRaw, n)
        const targetWrapped = wrap(i, n)
        const delta = wrappedDelta(targetWrapped, currentWrapped, n)
        const nextRaw = currentRaw + delta
        rawStepRef.current = nextRaw
        sim.current.target = nextRaw * spacing
      } else {
        const nextIdx = loop ? wrap(i, n) : clamp(i, 0, n - 1)
        rawStepRef.current = nextIdx
        sim.current.target = nextIdx * spacing
      }
    },
    [n, spacing, isVisualLoop, loop],
  )

  const stepBy = React.useCallback(
    (dir: number) => {
      if (n === 0) return
      if (isVisualLoop) {
        const nextRaw = Math.round(sim.current.target / spacing) + dir
        rawStepRef.current = nextRaw
        sim.current.target = nextRaw * spacing
      } else if (loop && n >= 2) {
        goTo(wrap(activeRef.current + dir, n))
      } else {
        goTo(clamp(activeRef.current + dir, 0, Math.max(0, n - 1)))
      }
    },
    [n, spacing, isVisualLoop, loop, goTo],
  )

  // Reset active print smoothly when the filtered slide set changes
  React.useEffect(() => {
    activeRef.current = 0
    rawStepRef.current = 0
    sim.current.off = 0
    sim.current.vel = 0
    sim.current.target = 0
    sim.current.a = []
    sim.current.w = []
    setActive(0)
    onChange?.(0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slidesIdentity])

  React.useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const ro = new ResizeObserver(() => {
      const r = root.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) return
      const cw = Math.round(Math.max(150, Math.min(cardWidth, r.width * 0.54, r.height * 0.5)))
      setSize({ w: r.width, h: r.height, cw })
    })
    ro.observe(root)
    return () => ro.disconnect()
  }, [cardWidth])

  // Keep the target on the active print when spacing changes
  React.useEffect(() => {
    if (isVisualLoop) {
      const rawIdx = rawStepRef.current
      sim.current.target = rawIdx * spacing
      sim.current.off = rawIdx * spacing
    } else {
      const clampedIdx = clamp(activeRef.current, 0, Math.max(0, n - 1))
      activeRef.current = clampedIdx
      rawStepRef.current = clampedIdx
      sim.current.target = clampedIdx * spacing
      sim.current.off = clampedIdx * spacing
    }
  }, [spacing, n, isVisualLoop])

  React.useEffect(() => {
    onChange?.(active)
  }, [active, onChange])

  // Simulation written straight to the DOM each animation frame
  React.useEffect(() => {
    const root = rootRef.current
    if (!root || n === 0) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    let visible = true
    let raf = 0
    let prev = performance.now()
    const S = sim.current
    const frame = (now: number) => {
      raf = 0
      if (!visible) return
      const dt = Math.min(0.033, (now - prev) / 1000)
      prev = now
      const { w, h, cw } = size
      const y0 = Math.max(24, h * 0.11)
      const effectiveSag = Math.min(opts.current.sag, Math.max(20, h * 0.08))
      const d = drag.current
      let lineVel: number
      if (d && d.moved) {
        lineVel = d.v * 1000
      } else {
        const before = S.off
        ;[S.off, S.vel] = springStep(S.off, S.vel, S.target, dt)
        lineVel = -(S.off - before) / Math.max(dt, 1e-3)
      }
      const g = reduce ? 0 : opts.current.swing
      const centerFloat = S.off / spacing
      const near = isVisualLoop ? wrap(Math.round(centerFloat), n) : nearestAt(S.off, spacing, n)
      if (isVisualLoop && d && d.moved) {
        rawStepRef.current = Math.round(centerFloat)
      }
      for (let i = 0; i < n; i++) {
        const el = cards.current[i]
        if (!el) continue
        const delta = isVisualLoop ? wrappedDelta(i, centerFloat, n) : i - centerFloat
        const x = w / 2 + delta * spacing
        if (x < -cw * 1.5 || x > w + cw * 1.5) {
          el.style.visibility = "hidden"
          continue
        }
        el.style.visibility = "visible"
        let a = S.a[i] || 0
        let av = S.w[i] || 0
        ;[a, av] = swingStep(a, av, lineVel, dt, g)
        if (g) a += Math.sin(now / 1300 + i * 1.7) * 0.0009 * g
        S.a[i] = a
        S.w[i] = av
        const y = stringY(x, w, y0, effectiveSag) - 6
        el.style.transform =
          "translate(" +
          (x - cw / 2).toFixed(1) +
          "px," +
          y.toFixed(1) +
          "px) rotate(" +
          a.toFixed(4) +
          "rad)"
        el.style.zIndex = String(i === near ? n + 1 : Math.max(1, n - Math.round(Math.abs(delta))))
      }
      pathRef.current?.setAttribute(
        "d",
        "M0 " + y0 + " Q" + w / 2 + " " + (y0 + 2 * effectiveSag) + " " + w + " " + y0,
      )
      if (near !== activeRef.current) {
        activeRef.current = near
        setActive(near)
      }
      raf = requestAnimationFrame(frame)
    }
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      if (visible && !raf) {
        prev = performance.now()
        raf = requestAnimationFrame(frame)
      }
    })
    io.observe(root)
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
    }
  }, [size, spacing, n, isVisualLoop])

  // Autoplay advances smoothly forward around the loop
  React.useEffect(() => {
    if (!autoplay || n < 2) return
    const t = window.setInterval(() => {
      if (document.hidden || drag.current || performance.now() - lastTouch.current < autoplay) return
      if (loop) {
        stepBy(1)
      } else {
        goTo(activeRef.current >= n - 1 ? 0 : activeRef.current + 1)
      }
    }, autoplay)
    return () => window.clearInterval(t)
  }, [autoplay, n, loop, stepBy, goTo])

  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest(".pl-bar")) return
    lastTouch.current = performance.now()
    drag.current = { x: e.clientX, off: sim.current.off, lx: e.clientX, lt: e.timeStamp, v: 0, moved: false }
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    if (!d.moved && Math.abs(dx) > 5) {
      d.moved = true
      setDragging(true)
      rootRef.current?.setPointerCapture(e.pointerId)
    }
    if (!d.moved) return
    const dt = Math.max(1, e.timeStamp - d.lt)
    d.v = 0.7 * ((e.clientX - d.lx) / dt) + 0.3 * d.v
    d.lx = e.clientX
    d.lt = e.timeStamp
    let off = d.off - dx
    if (!isVisualLoop) {
      const max = Math.max(0, (n - 1) * spacing)
      if (off < 0) off *= 0.35
      if (off > max) off = max + (off - max) * 0.35
    }
    sim.current.off = off
  }
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current
    drag.current = null
    lastTouch.current = performance.now()
    if (!d) return
    if (d.moved) {
      setDragging(false)
      sim.current.vel = -d.v * 1000
      if (isVisualLoop) {
        const nextRaw = Math.round((sim.current.off - d.v * 180) / spacing)
        rawStepRef.current = nextRaw
        sim.current.target = nextRaw * spacing
      } else {
        goTo(nearestAt(sim.current.off - d.v * 180, spacing, n))
      }
      return
    }
    const card = (e.target as HTMLElement).closest("[data-i]")
    if (card) {
      const idx = Number(card.getAttribute("data-i"))
      if (idx === activeRef.current && onActiveSlideClick) {
        onActiveSlideClick(idx)
      } else {
        goTo(idx)
      }
    }
  }
  const step = (dir: number) => {
    lastTouch.current = performance.now()
    stepBy(dir)
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") step(1)
    else if (e.key === "ArrowLeft") step(-1)
    else if ((e.key === "Enter" || e.key === " ") && onActiveSlideClick && e.target === rootRef.current) {
      onActiveSlideClick(activeRef.current)
    } else {
      return
    }
    e.preventDefault()
  }

  const safeActive = clamp(active, 0, Math.max(0, n - 1))
  const s = slides[safeActive] || {}

  return (
    <div
      ref={rootRef}
      className={["pl-root", className].filter(Boolean).join(" ")}
      style={{
        height,
        ["--pl-bg" as string]: background,
        ["--pl-ink" as string]: ink,
        ["--pl-hover-ink" as string]: background === "transparent" ? "#161513" : background,
        ["--pl-muted" as string]: "color-mix(in srgb, var(--pl-ink) 62%, transparent)",
        ["--pl-line" as string]: "color-mix(in srgb, var(--pl-ink) 22%, transparent)",
        ["--pl-cw" as string]: size.cw + "px",
        ...style,
      }}
      data-drag={dragging ? "1" : "0"}
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={0}
      onKeyDown={onKey}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <style>{PL_CSS}</style>
      <svg className="pl-string" aria-hidden="true">
        <path ref={pathRef} fill="none" stroke={string} strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      {slides.map((sl, i) => (
        <div
          key={sl.id || i}
          className="pl-card"
          data-i={i}
          data-on={i === safeActive ? "1" : "0"}
          ref={(el) => {
            cards.current[i] = el
          }}
          aria-hidden={i === safeActive ? undefined : true}
        >
          <div className="pl-print">
            <div className="pl-shot">
              {srcs[i] ? (
                <img
                  src={srcs[i]}
                  alt={sl.alt || sl.title || ""}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className={sl.objectPositionClass || "object-center"}
                />
              ) : null}
            </div>
            <div className="pl-note">{sl.title || ""}</div>
          </div>
          <div className="pl-peg" />
        </div>
      ))}
      <div className="pl-bar">
        <div className="pl-cap" key={slidesIdentity + ":" + safeActive} aria-hidden="true">
          {s.title ? <span className="pl-title">{s.title}</span> : null}
          {s.caption ? <span className="pl-sub">{s.caption}</span> : null}
        </div>
        <div className="pl-actions">
          {barExtra}
          <span className="pl-count" aria-hidden="true">
            <b>{pad2(safeActive + 1)}</b> / {pad2(n)}
          </span>
          <button
            type="button"
            className="pl-btn"
            aria-label="Previous photo"
            disabled={n < 2 || (!loop && safeActive <= 0)}
            onClick={() => step(-1)}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="pl-btn"
            aria-label="Next photo"
            disabled={n < 2 || (!loop && safeActive >= n - 1)}
            onClick={() => step(1)}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="pl-sr" aria-live="polite">
        {"Print " + (safeActive + 1) + " of " + n + (s.title ? ": " + s.title : "")}
      </div>
    </div>
  )
}
