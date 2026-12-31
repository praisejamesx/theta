import { SVGProps } from 'react';

export function ThetaLogo(props: SVGProps<SVGSVGElement> & { size?: number }) {
  const { size = 32, ...rest } = props;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      {...rest}
    >
      {/* Outer circle of theta — slightly imperfect, hand-drawn feel */}
      <circle
        cx="16"
        cy="16"
        r="13"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.9"
      />
      {/* Calligraphic curved line through the theta — varies in thickness */}
      <path
        d="M 6 16 
           C 8 14, 12 18, 16 16 
           C 20 14, 24 18, 26 16"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        fill="none"
        opacity="1"
      />
      {/* Subtle inner swirl for calligraphic character */}
      <path
        d="M 11 16 
           C 13 15, 15 17, 16 16"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        fill="none"
        opacity="0.5"
      />
    </svg>
  );
}

export default ThetaLogo;
