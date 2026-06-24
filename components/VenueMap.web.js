import React from 'react';

export default function VenueMap({ venue }) {
  const query = encodeURIComponent(`${venue || 'Melbourne'} Melbourne`);
  const mapUrl = `https://www.google.com/maps?q=${query}&output=embed`;

  if (!venue) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#f4f4f5',
          color: '#71717a',
          fontSize: 12,
          letterSpacing: 1.5,
          textTransform: 'uppercase',
        }}
      >
        Map unavailable
      </div>
    );
  }

  return (
    <iframe
      title={`Map of ${venue}`}
      src={mapUrl}
      width="100%"
      height="100%"
      style={{ border: 0, display: 'block' }}
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
      allowFullScreen
    />
  );
}
