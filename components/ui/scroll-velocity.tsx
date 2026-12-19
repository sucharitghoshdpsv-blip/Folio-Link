"use client";

import * as React from "react";
import {
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
  wrap,
} from "motion/react";
import { cn } from "@/lib/utils";

interface ScrollVelocityProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode[] | React.ReactNode | string;
  velocity?: number;
  movable?: boolean;
  clamp?: boolean;
}

const ScrollVelocity = React.forwardRef<HTMLDivElement, ScrollVelocityProps>(
  (
    {
      children,
      velocity = 5,
      movable = true,
      clamp = false,
      className,
      ...props
    },
    ref,
  ) => {
    const shouldReduceMotion = useReducedMotion();
    const baseX = useMotionValue(0);
    const { scrollY } = useScroll();
    const scrollVelocity = useVelocity(scrollY);
    const smoothVelocity = useSpring(scrollVelocity, {
      damping: 50,
      stiffness: 100,
    });
    const velocityFactor = useTransform(smoothVelocity, [0, 10000], [0, 5], {
      clamp,
    });

    const x = useTransform(baseX, (v) => `${wrap(0, -50, v)}%`);

    const directionFactor = React.useRef<number>(1);
    const scrollThreshold = React.useRef<number>(5);

    useAnimationFrame((_t, delta) => {
      if (shouldReduceMotion) return;
      if (movable) {
        move(delta);
      } else {
        if (Math.abs(scrollVelocity.get()) >= scrollThreshold.current) {
          move(delta);
        }
      }
    });

    function move(delta: number) {
      const clampedDelta = Math.min(delta, 50);
      let moveBy = directionFactor.current * velocity * (clampedDelta / 1000);
      if (velocityFactor.get() < 0) {
        directionFactor.current = -1;
      } else if (velocityFactor.get() > 0) {
        directionFactor.current = 1;
      }
      moveBy += directionFactor.current * moveBy * velocityFactor.get();
      baseX.set(baseX.get() + moveBy);
    }

    const renderTrackContent = () => {
      if (typeof children === "string") {
        return (
          <>
            <div className="flex shrink-0 flex-row items-center">
              {Array.from({ length: 5 }).map((_, idx) => (
                <span key={`a-${idx}`} className="mr-8 block shrink-0">
                  {children}
                </span>
              ))}
            </div>
            <div className="flex shrink-0 flex-row items-center" aria-hidden="true">
              {Array.from({ length: 5 }).map((_, idx) => (
                <span key={`b-${idx}`} className="mr-8 block shrink-0">
                  {children}
                </span>
              ))}
            </div>
          </>
        );
      }

      return (
        <>
          <div className="flex shrink-0 flex-row items-center *:mr-5 *:block *:shrink-0">
            {children}
          </div>
          <div
            className="flex shrink-0 flex-row items-center *:mr-5 *:block *:shrink-0"
            aria-hidden="true"
          >
            {children}
          </div>
        </>
      );
    };

    return (
      <div
        ref={ref}
        className={cn(
          "relative m-0 flex flex-nowrap overflow-hidden whitespace-nowrap leading-[0.8] tracking-[-0.03em]",
          className,
        )}
        {...props}
      >
        <motion.div
          className="flex w-max flex-row flex-nowrap whitespace-nowrap text-xl font-semibold uppercase md:text-2xl xl:text-4xl will-change-transform"
          style={{ x }}
        >
          {renderTrackContent()}
        </motion.div>
      </div>
    );
  },
);
ScrollVelocity.displayName = "ScrollVelocity";

export { ScrollVelocity, type ScrollVelocityProps };
