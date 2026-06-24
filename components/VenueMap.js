import React from 'react';
import { StyleSheet, View, Text } from 'react-native';
import { WebView } from 'react-native-webview';

export default function VenueMap({ venue }) {
  const query = encodeURIComponent(`${venue || 'Melbourne'} Melbourne`);
  const mapUrl = `https://www.google.com/maps?q=${query}&output=embed`;

  if (!venue) {
    return (
      <View style={styles.placeholder}>
        <Text style={styles.placeholderText}>Map unavailable</Text>
      </View>
    );
  }

  return <WebView source={{ uri: mapUrl }} style={styles.map} />;
}

const styles = StyleSheet.create({
  map: {
    flex: 1,
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f4f4f5',
  },
  placeholderText: {
    color: '#71717a',
    fontSize: 12,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
});
