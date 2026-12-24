import React, { useState } from 'react';

interface BrandMarkProps {
  size?: number;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ size = 34 }) => {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-lg bg-[#090B0E] border border-[#1E2430] flex items-center justify-center shrink-0"
      >
        <svg viewBox="0 0 32 32" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <path
            d="M16 3l11.2 6.5v13L16 29 4.8 22.5v-13L16 3z"
            stroke="#F7931A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <text
            x="16"
            y="20.5"
            textAnchor="middle"
            fill="#F7931A"
            fontSize="14"
            fontWeight="700"
            fontFamily="Poppins, sans-serif"
          >
            B
          </text>
        </svg>
      </div>
    );
  }

  return (
    <img
      src="/src/assets/images/app_icon_btc_1798084780506.jpg"
      alt="Símbolo Mestre do Bitcoin"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      style={{ width: size, height: size }}
      className="rounded-lg object-cover border border-[#1E2430] shrink-0"
    />
  );
};
