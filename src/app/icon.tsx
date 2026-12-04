import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#ffffff',
        }}
      >
        <svg width="142" height="142" viewBox="0 0 120 120">
          <polygon points="60,8 14,34 14,86 30,96 30,44 50,33 60,72" fill="#EF3353" />
          <polygon points="60,8 106,34 106,86 90,96 90,44 70,33 60,72" fill="#9E2A3B" />
          <polygon points="26,112 46,62 60,92 60,104 42,95" fill="#EF3353" />
          <polygon points="94,112 74,62 60,92 60,104 78,95" fill="#9E2A3B" />
        </svg>
      </div>
    ),
    { ...size }
  );
}
