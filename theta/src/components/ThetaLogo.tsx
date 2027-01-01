import { SVGProps } from 'react';

export function ThetaLogo(props: SVGProps<SVGSVGElement> & { size?: number }) {
  const { size = 30, ...rest } = props;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      {...rest}
    >
      {/* Cursive theta bowl - organic, slightly irregular oval */}
      <path
        d="M 11 8
           C 15 6, 21 5, 25 8
           C 28 11, 29 16, 27 20
           C 25 23, 21 25, 17 26
           C 13 27, 9 26, 6 23
           C 3 20, 2 15, 4 12
           C 6 9, 8 8, 11 8 Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        opacity="1"
      />
      {/* Cursive cross stroke - single sweeping line that enters and exits the bowl organically */}
      <path
        d="M 5 13
           C 8 11, 12 14, 16 13
           C 20 12, 24 15, 27 13"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
        opacity="1"
      />
    </svg>
  );
}

export default ThetaLogo;
