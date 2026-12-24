import React, { useState } from 'react';
import type { TickerKey } from '../types';

interface LogoAsset {
  src: string;
  surfaceClass: string;
  imgClass: string;
}

function getInitials(label: string): string {
  const words = label
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'BT';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

const LogoImage: React.FC<{
  asset: LogoAsset;
  alt: string;
  size: number;
}> = ({ asset, alt, size }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-lg bg-[#161B26] border border-[#2A3346] flex items-center justify-center shrink-0 text-[#F8FAFC] font-semibold tracking-tight select-none"
        aria-label={alt}
      >
        <span style={{ fontSize: Math.max(10, Math.round(size * 0.34)) }}>
          {getInitials(alt)}
        </span>
      </div>
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className={`rounded-lg overflow-hidden flex items-center justify-center shrink-0 ${asset.surfaceClass}`}
    >
      <img
        src={asset.src}
        alt={alt}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className={asset.imgClass}
      />
    </div>
  );
};

function resolveExchangeAsset(tickerKey: TickerKey, name: string): LogoAsset {
  const lower = name.toLowerCase();

  if (tickerKey === 'binance' || lower.includes('binance')) {
    return {
      src: '/logos/binance.png',
      surfaceClass: 'bg-[#12161F] border border-[#F0B90B]/30 p-1',
      imgClass: 'w-full h-full object-contain',
    };
  }

  if (tickerKey === 'bitso' || lower.includes('bitso')) {
    return {
      src: '/logos/bitso.png',
      surfaceClass: 'bg-transparent border border-white/10',
      imgClass: 'w-full h-full object-cover',
    };
  }

  if (tickerKey === 'foxbit' || lower.includes('foxbit')) {
    return {
      src: '/logos/foxbit.png',
      surfaceClass: 'bg-[#12161F] border border-[#FF6B00]/30 p-0.5',
      imgClass: 'w-full h-full object-contain',
    };
  }

  if (tickerKey === 'mercadobitcoin' || lower.includes('mercado')) {
    return {
      src: '/logos/mercadobitcoin.png',
      surfaceClass: 'bg-[#12161F] border border-[#EF6C00]/30 p-0.5',
      imgClass: 'w-full h-full object-contain',
    };
  }

  if (tickerKey === 'novadax' || lower.includes('novadax')) {
    return {
      src: '/logos/novadax.png',
      surfaceClass: 'bg-white/95 border border-white/20 p-1',
      imgClass: 'w-full h-full object-contain',
    };
  }

  if (lower.includes('bipa')) {
    return {
      src: '/logos/bipa.png',
      surfaceClass: 'bg-white/95 border border-white/20 p-0.5',
      imgClass: 'w-full h-full object-contain',
    };
  }

  return {
    src: '/logos/coingecko.png',
    surfaceClass: 'bg-[#12161F] border border-[#8DC63F]/30 p-0.5',
    imgClass: 'w-full h-full object-contain',
  };
}

interface ExchangeLogoProps {
  tickerKey: TickerKey;
  name?: string;
  size?: number;
}

export const ExchangeLogo: React.FC<ExchangeLogoProps> = ({
  tickerKey,
  name = '',
  size = 32,
}) => {
  const asset = resolveExchangeAsset(tickerKey, name);
  return <LogoImage asset={asset} alt={name || tickerKey} size={size} />;
};

function resolveP2PAsset(id: string, name: string): LogoAsset {
  const key = `${id} ${name}`.toLowerCase();

  if (key.includes('robosats')) {
    return {
      src: '/logos/robosats.png',
      surfaceClass: 'bg-white/95 border border-white/20 p-0.5',
      imgClass: 'w-full h-full object-contain',
    };
  }

  if (key.includes('bisq')) {
    return {
      src: '/logos/bisq.png',
      surfaceClass: 'bg-[#12161F] border border-[#10B981]/30 p-1',
      imgClass: 'w-full h-full object-contain',
    };
  }

  if (key.includes('vexl')) {
    return {
      src: '/logos/vexl.jpg',
      surfaceClass: 'bg-[#F3D16A] border border-white/15',
      imgClass: 'w-full h-full object-cover',
    };
  }

  if (key.includes('hodl')) {
    return {
      src: '/logos/hodlhodl.png',
      surfaceClass: 'bg-[#12161F] border border-[#38BDF8]/30 p-0.5',
      imgClass: 'w-full h-full object-contain',
    };
  }

  if (key.includes('peach')) {
    return {
      src: '/logos/peach.png',
      surfaceClass: 'bg-white/95 border border-white/20 p-0.5',
      imgClass: 'w-full h-full object-contain',
    };
  }

  return {
    src: '/icon.svg',
    surfaceClass: 'bg-[#090B0E] border border-[#F7931A]/30',
    imgClass: 'w-full h-full object-cover',
  };
}

interface P2PLogoProps {
  id: string;
  name: string;
  size?: number;
}

export const P2PLogo: React.FC<P2PLogoProps> = ({ id, name, size = 34 }) => {
  const asset = resolveP2PAsset(id, name);
  return <LogoImage asset={asset} alt={name || id} size={size} />;
};
