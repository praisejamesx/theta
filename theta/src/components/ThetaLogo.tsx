import { SVGProps } from 'react';

/**
 * theta — a handwritten, open-loop cursive theta.
 * An organic bowl drawn in one motion that never quite closes at the top right,
 * crossed by a single sweeping, wavy stroke that exits up and to the right like
 * a pen leaving the page.
 */
export function ThetaLogo(props: SVGProps<SVGSVGElement> & { size?: number }) {
  const { size = 28, ...rest } = props;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      {...rest}
    >
      <g transform="rotate(-5 16 16)" strokeLinecap="round" strokeLinejoin="round">
        {/* open-loop bowl — starts top right, sweeps around, leaves a gap */}
        <path
          d="M 21.6 6.4
             C 18.2 4.5, 13.2 4.6, 9.5 7.2
             C 5.7 9.9, 3.7 14.3, 4.4 18.6
             C 5.2 23.4, 9.6 27.2, 15.2 27.4
             C 20.6 27.6, 25.4 24.6, 27 20.2
             C 28 17.2, 27.8 13.4, 26.2 10.6
             C 25.7 9.7, 25.1 8.9, 24.4 8.3"
          stroke="currentColor"
          strokeWidth="2.1"
          fill="none"
        />
        {/* sweeping curvy cross-stroke — enters left, rides a wave through the
            bowl, and flicks out beyond the loop to the upper right */}
        <path
          d="M 2.2 18.3
             C 6.1 18.3, 7.6 12.2, 12.4 12.2
             C 16.3 12.2, 17.8 17.8, 21.6 17.8
             C 25.4 17.8, 26.8 11.6, 30.2 9.8"
          stroke="currentColor"
          strokeWidth="2.3"
          fill="none"
        />
      </g>
    </svg>
  );
}

export default ThetaLogo;
