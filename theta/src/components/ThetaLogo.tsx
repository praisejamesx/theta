import { SVGProps } from 'react';

/**
 * Stylistic theta: a small, calligraphic θ with a curvy, variable-width
 * line sweeping through it — hand-drawn feel, not a rigid geometric O.
 */
export function ThetaLogo(props: SVGProps<SVGSVGElement> & { size?: number }) {
  const { size = 40, ...rest } = props;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      {...rest}
    >
      {/* Outer bowl — slightly irregular, like a hand-drawn O */}
      <path
        d="M 20 6
           C 26 6, 32 11, 34 18
           C 35 25, 30 32, 23 34
           C 16 36, 9 31, 7 23
           C 6 16, 10 10, 16 8
           C 19 7, 20 6, 20 6 Z"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        opacity="0.95"
      />
      {/* The cross-stroke — curvy, calligraphic, tapering at ends */}
      <path
        d="M 9 20
           C 12 18, 16 22, 20 20
           C 24 18, 28 22, 31 20"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
        opacity="1"
      />
      {/* Inner swirl for calligraphic character */}
      <path
        d="M 14 20
           C 16 19, 18 21, 20 20"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        fill="none"
        opacity="0.45"
      />
    </svg>
  );
}

export default ThetaLogo;
