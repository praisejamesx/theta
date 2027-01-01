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
      {/* Cursive theta bowl - organic, hand-drawn, slightly irregular */}
      <path
        d="M 11 8
           C 14 6, 19 5, 23 8
           C 26 11, 28 16, 26 20
           C 24 23, 20 25, 16 26
           C 12 27, 8 26, 5 23
           C 2 20, 1 15, 3 12
           C 5 9, 8 8, 11 8 Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        opacity="1"
      />
      {/* Cursive cross stroke - sweeping calligraphic line like ϑ */}
      <path
        d="M 4 13
           C 7 11, 11 14, 16 13
           C 21 12, 25 15, 28 13"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
        opacity="1"
      />
      {/* Inner accent - calligraphic flourish */}
      <path
        d="M 11 16
           Q 13 15, 15 16
           Q 17 17, 16 16"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        fill="none"
        opacity="0.5"
      />
    </svg>
  );
}

export default ThetaLogo;
