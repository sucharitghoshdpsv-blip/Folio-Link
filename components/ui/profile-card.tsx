"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Check, Users, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ProfileCardProps {
  name?: string;
  description?: string;
  image?: string;
  isVerified?: boolean;
  followers?: number;
  following?: number;
  followersDisplay?: string;
  followersLabel?: string;
  secondaryDisplay?: string;
  secondaryLabel?: string;
  platformBadge?: ReactNode;
  imagePositionClass?: string;
  ctaLabel?: string;
  ctaHref?: string;
  followingLabel?: string;
  enableAnimations?: boolean;
  className?: string;
  onFollow?: () => void;
  isFollowing?: boolean;
}

export function ProfileCard({
  name = "Sophie Bennett",
  description = "Product Designer who focuses on simplicity & usability.",
  image = "/src/assets/images/coco_banner_happy_1796801797278.jpg",
  isVerified = true,
  followers = 312,
  following = 48,
  followersDisplay,
  followersLabel = "followers",
  secondaryDisplay,
  secondaryLabel = "following",
  platformBadge,
  imagePositionClass = "object-center",
  ctaLabel = "Follow +",
  ctaHref,
  followingLabel = "Following",
  enableAnimations = true,
  className,
  onFollow = () => {},
  isFollowing = false,
}: ProfileCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const shouldAnimate = enableAnimations && !shouldReduceMotion;

  const containerVariants = {
    rest: {
      scale: 1,
      y: 0,
      filter: "blur(0px)",
    },
    hover: shouldAnimate
      ? {
          scale: 1.02,
          y: -4,
          filter: "blur(0px)",
          transition: {
            type: "spring" as const,
            stiffness: 400,
            damping: 28,
            mass: 0.6,
          },
        }
      : {},
  };

  const imageVariants = {
    rest: { scale: 1 },
    hover: { scale: 1.05 },
  };

  const contentVariants = {
    hidden: {
      opacity: 0,
      y: 20,
      filter: "blur(4px)",
    },
    visible: {
      opacity: 1,
      y: 0,
      filter: "blur(0px)",
      transition: {
        type: "spring" as const,
        stiffness: 400,
        damping: 28,
        mass: 0.6,
        staggerChildren: 0.08,
        delayChildren: 0.06,
      },
    },
  };

  const itemVariants = {
    hidden: {
      opacity: 0,
      y: 15,
      scale: 0.95,
      filter: "blur(2px)",
    },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      filter: "blur(0px)",
      transition: {
        type: "spring" as const,
        stiffness: 400,
        damping: 25,
        mass: 0.5,
      },
    },
  };

  const letterVariants = {
    hidden: {
      opacity: 0,
      scale: 0.8,
    },
    visible: {
      opacity: 1,
      scale: 1,
      transition: {
        type: "spring" as const,
        damping: 8,
        stiffness: 200,
        mass: 0.8,
      },
    },
  };

  const resolvedFollowers =
    followersDisplay !== undefined
      ? followersDisplay
      : (isFollowing ? followers + 1 : followers).toLocaleString();
  const resolvedSecondary =
    secondaryDisplay !== undefined ? secondaryDisplay : following.toLocaleString();

  return (
    <motion.div
      data-slot="profile-hover-card"
      initial="rest"
      whileHover="hover"
      variants={containerVariants}
      className={cn(
        "relative w-80 h-96 rounded-3xl border border-border/20 text-card-foreground overflow-hidden shadow-xl shadow-black/20 cursor-pointer group backdrop-blur-sm",
        "dark:shadow-black/40",
        className,
      )}
    >
      {/* Full Cover Image */}
      <motion.img
        src={image}
        alt={name}
        referrerPolicy="no-referrer"
        className={cn("absolute inset-0 w-full h-full object-cover", imagePositionClass)}
        variants={imageVariants}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
      />

      {/* Smooth Blur Overlay - Multiple layers for seamless fade */}
      <div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/35 via-background/15 to-transparent" />
      <div className="absolute bottom-0 left-0 right-0 h-52 bg-gradient-to-t from-background/95 via-background/60 via-background/25 to-transparent backdrop-blur-[1px]" />
      <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-background/95 via-background/45 to-transparent backdrop-blur-sm" />

      {/* Optional top platform badge */}
      {platformBadge && (
        <div className="absolute top-4 left-4 z-10 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/55 px-3 py-1 text-xs font-medium text-white backdrop-blur-md transition-[transform,box-shadow,border-color,background-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04] group-hover:border-white/40 group-hover:shadow-[0_0_16px_rgba(255,255,255,0.22)] hover:scale-[1.07] hover:bg-black/70 hover:shadow-[0_0_22px_rgba(255,255,255,0.34)]">
          {platformBadge}
        </div>
      )}

      {/* Content */}
      <motion.div
        variants={contentVariants}
        initial={shouldAnimate ? "hidden" : "visible"}
        animate="visible"
        className="absolute bottom-0 left-0 right-0 p-6 space-y-3.5 text-left"
      >
        {/* Name and Verification */}
        <motion.div variants={itemVariants} className="flex items-center gap-2">
          <motion.h2
            className="text-2xl font-bold text-foreground"
            variants={{
              visible: {
                transition: {
                  staggerChildren: 0.02,
                },
              },
            }}
          >
            {name.split("").map((letter, index) => (
              <motion.span
                key={index}
                variants={letterVariants}
                className="inline-block"
              >
                {letter === " " ? "\u00A0" : letter}
              </motion.span>
            ))}
          </motion.h2>
          {isVerified && (
            <motion.div
              variants={itemVariants}
              className="flex items-center justify-center w-4 h-4 rounded-full bg-green-500 text-white shrink-0"
              whileHover={{
                scale: 1.1,
                rotate: 5,
                transition: { type: "spring", stiffness: 400, damping: 20 },
              }}
            >
              <Check className="w-2.5 h-2.5" aria-hidden="true" />
            </motion.div>
          )}
        </motion.div>

        {/* Description */}
        <motion.p
          variants={itemVariants}
          className="text-muted-foreground text-sm leading-relaxed line-clamp-2"
        >
          {description}
        </motion.p>

        {/* Stats */}
        <motion.div
          variants={itemVariants}
          className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1"
        >
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="font-semibold text-foreground tabular-nums">
              {resolvedFollowers}
            </span>
            {followersLabel && <span className="text-xs">{followersLabel}</span>}
          </div>
          {resolvedSecondary && (
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-semibold text-foreground tabular-nums">
                {resolvedSecondary}
              </span>
              {secondaryLabel && <span className="text-xs">{secondaryLabel}</span>}
            </div>
          )}
        </motion.div>

        {/* Follow / Visit Site CTA */}
        {ctaHref ? (
          <motion.a
            href={ctaHref}
            target={ctaHref.startsWith("mailto:") ? undefined : "_blank"}
            rel={ctaHref.startsWith("mailto:") ? undefined : "noopener noreferrer"}
            variants={itemVariants}
            onClick={(e) => {
              e.stopPropagation();
              onFollow();
            }}
            whileHover={{
              scale: 1.02,
              transition: { type: "spring", stiffness: 400, damping: 25 },
            }}
            whileTap={{ scale: 0.98 }}
            className={cn(
              "w-full cursor-pointer py-3 px-4 rounded-2xl font-semibold text-sm transition-all duration-200",
              "inline-flex items-center justify-center gap-2 border border-border/20 shadow-sm",
              "bg-foreground text-background hover:bg-foreground/90",
              "transform-gpu",
            )}
          >
            <span>{ctaLabel}</span>
            <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </motion.a>
        ) : (
          <motion.button
            type="button"
            variants={itemVariants}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onFollow();
            }}
            whileHover={{
              scale: 1.02,
              transition: { type: "spring", stiffness: 400, damping: 25 },
            }}
            whileTap={{ scale: 0.98 }}
            className={cn(
              "w-full cursor-pointer py-3 px-4 rounded-2xl font-semibold text-sm transition-all duration-200",
              "border border-border/20 shadow-sm",
              isFollowing
                ? "bg-muted text-muted-foreground hover:bg-muted/80"
                : "bg-foreground text-background hover:bg-foreground/90",
              "transform-gpu",
            )}
          >
            {isFollowing ? followingLabel : ctaLabel}
          </motion.button>
        )}
      </motion.div>
    </motion.div>
  );
}
