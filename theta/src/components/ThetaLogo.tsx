import { SVGProps } from 'react';

export function ThetaLogo(props: SVGProps<SVGSVGElement> & { size?: number }) {
  const { size = 28, ...rest } = props;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      {...rest}
    >
      {/* Outer bowl - slightly imperfect, organic curve */}
      <path
        d="M 16 6
           C 21 6, 26 10, 27 16
           C 28 22, 23 28, 17 30
           C 11 32, 6 28, 5 22
           C 4 16, 8 10, 12 8
           C 15 7, 16 6, 16 6 Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        opacity="0.9"
      />
      {/* Curved middle stroke - calligraphic S-curve instead of straight line */}
      <path
        d="M 8 16
           C 11 14, 14 18, 16 16
           C 18 14, 21 18, 24 16"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        fill="none"
        opacity="1"
      />
      {/* Subtle inner accent curve */}
      <path
        d="M 12 16
           Q 14 15, 16 16"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        fill="none"
        opacity="0.5"
      />
    </svg>
  );
}

export default ThetaLogo;
