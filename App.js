import React, { useEffect, useMemo, useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  Pressable,
  Modal,
  StyleSheet,
  Dimensions,
  Linking,
  StatusBar,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from './firebaseConfig';
import VenueMap from './components/VenueMap';
import {
  Search,
  MapPin,
  Bookmark,
  User,
  ChevronLeft,
  Heart,
  Share as ShareIcon,
  Calendar,
  CircleDollarSign,
  ArrowRight,
} from 'lucide-react-native';
import { useFonts, PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const APP_MAX_WIDTH = 430;
const CONTENT_WIDTH = Math.min(SCREEN_WIDTH, APP_MAX_WIDTH);
const GRID_GAP = 14;
const GRID_PADDING = 20;
const CARD_WIDTH = (CONTENT_WIDTH - GRID_PADDING * 2 - GRID_GAP) / 2;

const toGrayscaleUrl = (url) =>
  url ? `https://images.weserv.nl/?url=${encodeURIComponent(url)}&filt=greyscale` : null;

export default function App() {
  const [activeTab, setActiveTab] = useState('Explore');
  const [activeCategory, setActiveCategory] = useState('All');
  const [selectedFlyer, setSelectedFlyer] = useState(null);
  const [activeImageId, setActiveImageId] = useState(null);
  const [savedIds, setSavedIds] = useState([]);
  const [flyers, setFlyers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [fontsLoaded] = useFonts({
    PlayfairDisplay_700Bold,
  });

  useEffect(() => {
    const flyersQuery = query(collection(db, 'flyers'), orderBy('date', 'asc'));
    const unsubscribe = onSnapshot(
      flyersQuery,
      (snapshot) => {
        const data = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
        setFlyers(data);
        setLoadError(null);
        setIsLoading(false);
      },
      (error) => {
        console.error('Firestoreの読み込みに失敗しました:', error);
        setLoadError(error.message);
        setIsLoading(false);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    setActiveTab('Explore');
    setActiveCategory('All');
    setSelectedFlyer(null);

    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;

    const resetToHome = () => {
      setActiveTab('Explore');
      setActiveCategory('All');
      setSelectedFlyer(null);
    };

    window.addEventListener('pageshow', resetToHome);
    return () => window.removeEventListener('pageshow', resetToHome);
  }, []);

  const categories = useMemo(
    () => ['All', ...new Set(flyers.map((f) => f.category).filter(Boolean))],
    [flyers]
  );

  const filteredFlyers =
    activeCategory === 'All' ? flyers : flyers.filter((f) => f.category === activeCategory);
  const savedFlyers = flyers.filter((flyer) => savedIds.includes(flyer.id));
  const featuredFlyer = flyers[0];

  const toggleSaved = (flyerId) => {
    setSavedIds((current) =>
      current.includes(flyerId) ? current.filter((id) => id !== flyerId) : [...current, flyerId]
    );
  };

  const openInMapsApp = (venue) => {
    const mapQuery = encodeURIComponent(`${venue || 'Melbourne'} Melbourne`);
    const url = Platform.select({
      ios: `maps:0,0?q=${mapQuery}`,
      android: `geo:0,0?q=${mapQuery}`,
      default: `https://www.google.com/maps/search/?api=1&query=${mapQuery}`,
    });
    Linking.openURL(url).catch(() =>
      Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${mapQuery}`)
    );
  };

  const openSource = (sourceUrl) => {
    if (sourceUrl) {
      Linking.openURL(sourceUrl);
    }
  };

  if (!fontsLoaded) {
    return <View style={styles.root} />;
  }

  const renderImage = (url, style, grayscale = false, resizeMode = 'cover') => {
    const imageUrl = grayscale ? toGrayscaleUrl(url) : url;

    if (!imageUrl) {
      return (
        <View style={[style, styles.imagePlaceholder]}>
          <Text style={styles.imagePlaceholderText}>M/FM</Text>
        </View>
      );
    }

    return <Image source={{ uri: imageUrl }} style={style} resizeMode={resizeMode} />;
  };

  const renderFlyerCard = (flyer) => {
    const isSaved = savedIds.includes(flyer.id);
    const isImageActive = activeImageId === flyer.id;
    const isSaleEnded = flyer.ticketSaleEnded || flyer.ticketStatus === 'ended';

    return (
      <View key={flyer.id} style={styles.gridItem}>
        <Pressable
          style={[styles.gridImageWrap, isSaleEnded && styles.gridImageWrapEnded]}
          onMouseEnter={() => setActiveImageId(flyer.id)}
          onMouseLeave={() => setActiveImageId(null)}
          onTouchStart={() => setActiveImageId(flyer.id)}
          onTouchEnd={() => setActiveImageId(null)}
          onTouchCancel={() => setActiveImageId(null)}
          onPress={() => setSelectedFlyer(flyer)}
        >
          {renderImage(flyer.imageUrl, styles.gridImage, !isImageActive)}
          {isSaleEnded && (
            <View pointerEvents="none" style={styles.endedOverlay}>
              <Text style={styles.soldOutText}>SOLD OUT</Text>
            </View>
          )}
          <TouchableOpacity
            style={styles.cardSaveButton}
            onPress={(event) => {
              event.stopPropagation?.();
              toggleSaved(flyer.id);
            }}
          >
            <Heart
              size={16}
              color={isSaved ? '#18181b' : '#fff'}
              fill={isSaved ? '#fff' : 'transparent'}
              strokeWidth={1.8}
            />
          </TouchableOpacity>
        </Pressable>
      </View>
    );
  };

  const renderState = () => {
    if (isLoading) {
      return (
        <View style={styles.emptyState}>
          <ActivityIndicator color="#18181b" />
          <Text style={styles.emptyStateTitle}>Loading events</Text>
          <Text style={styles.emptyStateBody}>Preparing the latest Melbourne collection.</Text>
        </View>
      );
    }

    if (loadError) {
      return (
        <View style={styles.emptyState}>
          <Text style={styles.emptyStateTitle}>Could not load events</Text>
          <Text style={styles.emptyStateBody}>Check the Firebase setup and try again.</Text>
        </View>
      );
    }

    return null;
  };

  const renderExplore = () => (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.categoryScroll}
        contentContainerStyle={styles.categoryContent}
      >
        {categories.map((category) => {
          const isActive = activeCategory === category;
          return (
            <TouchableOpacity
              key={category}
              onPress={() => setActiveCategory(category)}
              style={[styles.categoryButton, isActive && styles.categoryButtonActive]}
            >
              <Text style={[styles.categoryText, isActive && styles.categoryTextActive]}>
                {category}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {activeCategory === 'All' && featuredFlyer && (
        <View style={styles.featuredSection}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionKicker}>Highlight</Text>
              <Text style={styles.sectionTitle}>Tonight in Melbourne</Text>
            </View>
            <Text style={styles.sectionCount}>{flyers.length} events</Text>
          </View>

          <TouchableOpacity activeOpacity={0.9} onPress={() => setSelectedFlyer(featuredFlyer)}>
            <View style={styles.featuredImageWrap}>
              {renderImage(
                featuredFlyer.bannerUrl || featuredFlyer.imageUrl,
                styles.featuredImage,
                false,
                'cover'
              )}
              <LinearGradient
                colors={['transparent', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.9)']}
                style={styles.featuredGradient}
              />
              <View style={styles.featuredTextBox}>
                <Text style={styles.featuredCategory}>{featuredFlyer.category || 'Event'}</Text>
                <Text style={styles.featuredTitle} numberOfLines={3}>
                  {featuredFlyer.title}
                </Text>
                <View style={styles.featuredVenueRow}>
                  <MapPin size={15} color="#d4d4d8" />
                  <Text style={styles.featuredVenue} numberOfLines={1}>
                    {featuredFlyer.venue}
                  </Text>
                </View>
              </View>
            </View>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.gridSection}>
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionKicker}>Collection</Text>
            <Text style={styles.sectionTitle}>
              {activeCategory === 'All' ? 'All flyers' : activeCategory}
            </Text>
          </View>
          <Text style={styles.sectionCount}>{filteredFlyers.length}</Text>
        </View>

        {renderState()}

        {!isLoading && !loadError && filteredFlyers.length === 0 && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyStateTitle}>No flyers found</Text>
            <Text style={styles.emptyStateBody}>Try another category.</Text>
          </View>
        )}

        <View style={styles.grid}>{filteredFlyers.map(renderFlyerCard)}</View>
      </View>
    </ScrollView>
  );

  const renderSaved = () => (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <View style={styles.plainSection}>
        <Text style={styles.sectionKicker}>Saved</Text>
        <Text style={styles.pageTitle}>Your shortlist</Text>
        <Text style={styles.pageIntro}>
          Keep a compact list of places to revisit while planning your day.
        </Text>
      </View>

      <View style={styles.gridSection}>
        {savedFlyers.length === 0 ? (
          <View style={styles.emptyState}>
            <Bookmark size={26} color="#71717a" strokeWidth={1.4} />
            <Text style={styles.emptyStateTitle}>No saved events yet</Text>
            <Text style={styles.emptyStateBody}>Tap the heart on a flyer to save it here.</Text>
          </View>
        ) : (
          <View style={styles.grid}>{savedFlyers.map(renderFlyerCard)}</View>
        )}
      </View>
    </ScrollView>
  );

  const renderProfile = () => (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
      <View style={styles.profileHero}>
        <Text style={styles.profileLogo}>
          M<Text style={styles.headerTitleMuted}>/</Text>FM
        </Text>
        <Text style={styles.profileTitle}>Melbourne Flyer Museum</Text>
        <Text style={styles.profileBody}>
          A pocket-sized guide to current performances, exhibitions, comedy, film, and live music
          across Melbourne.
        </Text>
      </View>

      <View style={styles.profileStats}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{flyers.length}</Text>
          <Text style={styles.statLabel}>Events</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{categories.length - 1}</Text>
          <Text style={styles.statLabel}>Categories</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statValue}>{savedFlyers.length}</Text>
          <Text style={styles.statLabel}>Saved</Text>
        </View>
      </View>
    </ScrollView>
  );

  const renderActiveTab = () => {
    if (activeTab === 'Saved') return renderSaved();
    if (activeTab === 'Profile') return renderProfile();
    return renderExplore();
  };

  const renderNavItem = (tab, Icon) => {
    const isActive = activeTab === tab;

    return (
      <TouchableOpacity style={styles.navItem} onPress={() => setActiveTab(tab)}>
        <View style={[styles.navIconWrap, isActive && styles.navIconActiveWrap]}>
          <Icon size={20} color={isActive ? '#18181b' : '#a1a1aa'} strokeWidth={1.5} />
        </View>
        <Text style={[styles.navLabel, isActive && styles.navLabelActive]}>{tab}</Text>
      </TouchableOpacity>
    );
  };

  const selectedIsSaved = selectedFlyer ? savedIds.includes(selectedFlyer.id) : false;

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.appFrame}>
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>
              M<Text style={styles.headerTitleMuted}>/</Text>FM
            </Text>
            <Text style={styles.headerSubtitle}>Melbourne Flyer Museum</Text>
          </View>
          <TouchableOpacity style={styles.iconButton}>
            <Search size={20} color="#18181b" strokeWidth={1.5} />
          </TouchableOpacity>
        </View>

        {renderActiveTab()}

        <View style={styles.bottomNav}>
          {renderNavItem('Explore', MapPin)}
          {renderNavItem('Saved', Bookmark)}
          {renderNavItem('Profile', User)}
        </View>
      </View>

      <Modal
        visible={!!selectedFlyer}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedFlyer(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            {selectedFlyer && (
              <>
                <View style={styles.modalHeaderBar}>
                  <TouchableOpacity
                    onPress={() => setSelectedFlyer(null)}
                    style={styles.modalHeaderButton}
                  >
                    <ChevronLeft size={27} color="#fff" strokeWidth={1.5} />
                  </TouchableOpacity>
                  <View style={styles.modalHeaderActions}>
                    <TouchableOpacity
                      style={styles.modalHeaderButton}
                      onPress={() => toggleSaved(selectedFlyer.id)}
                    >
                      <Heart
                        size={20}
                        color="#fff"
                        fill={selectedIsSaved ? '#fff' : 'transparent'}
                        strokeWidth={1.6}
                      />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.modalHeaderButton}
                      onPress={() => openSource(selectedFlyer.sourceUrl)}
                    >
                      <ShareIcon size={20} color="#fff" strokeWidth={1.5} />
                    </TouchableOpacity>
                  </View>
                </View>

                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalScroll}>
                  <View style={styles.modalImageWrap}>
                    {renderImage(
                      selectedFlyer.imageUrl || selectedFlyer.bannerUrl,
                      styles.modalImage,
                      false,
                      'cover'
                    )}
                  </View>

                  <View style={styles.modalContent}>
                    <View style={styles.modalGrabber} />

                    <Text style={styles.modalCategory}>{selectedFlyer.category || 'Event'}</Text>
                    <Text style={styles.modalTitle}>{selectedFlyer.title}</Text>

                    <View style={styles.infoPanel}>
                      <View style={styles.infoRow}>
                        <View style={styles.infoIconCircle}>
                          <MapPin size={22} color="#18181b" strokeWidth={1.4} />
                        </View>
                        <View style={styles.infoTextBlock}>
                          <Text style={styles.infoLabel}>Venue</Text>
                          <Text style={styles.infoValue}>{selectedFlyer.venue}</Text>
                        </View>
                      </View>
                      <View style={styles.infoDivider} />
                      <View style={styles.infoRow}>
                        <View style={styles.infoIconCircle}>
                          <Calendar size={22} color="#18181b" strokeWidth={1.4} />
                        </View>
                        <View style={styles.infoTextBlock}>
                          <Text style={styles.infoLabel}>Dates</Text>
                      <Text style={styles.infoValue}>{selectedFlyer.date}</Text>
                      {selectedFlyer.dateCount > 1 && (
                        <Text style={styles.infoHint}>{selectedFlyer.dateCount} dates grouped</Text>
                      )}
                        </View>
                      </View>
                      <View style={styles.infoDivider} />
                      <View style={styles.infoRow}>
                        <View style={styles.infoIconCircle}>
                          <CircleDollarSign size={22} color="#18181b" strokeWidth={1.4} />
                        </View>
                        <View style={styles.infoTextBlock}>
                          <Text style={styles.infoLabel}>Tickets</Text>
                          <Text
                            style={[
                              styles.infoValue,
                              selectedFlyer.isFree && styles.freeTicketText,
                            ]}
                          >
                            {selectedFlyer.isFree ? 'Free entry' : 'View Event for tickets'}
                          </Text>
                          <Text style={styles.infoHint}>
                            {selectedFlyer.isFree
                              ? 'No ticket price listed'
                              : 'Use View Event to check ticket details'}
                          </Text>
                          <View
                            style={[
                              styles.statusPill,
                              (selectedFlyer.ticketSaleEnded ||
                                selectedFlyer.ticketStatus === 'ended') &&
                                styles.statusPillEnded,
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusPillText,
                                (selectedFlyer.ticketSaleEnded ||
                                  selectedFlyer.ticketStatus === 'ended') &&
                                  styles.statusPillTextEnded,
                              ]}
                            >
                              {selectedFlyer.ticketStatusLabel || 'Check availability'}
                            </Text>
                          </View>
                        </View>
                      </View>
                    </View>

                    <View style={styles.aboutSection}>
                      <Text style={styles.aboutHeading}>About</Text>
                      <Text style={styles.aboutText}>
                        {selectedFlyer.description || 'Details are available from the event source.'}
                      </Text>
                    </View>

                    <View style={styles.aboutSection}>
                      <Text style={styles.aboutHeading}>Location</Text>
                      <View style={styles.mapWrap}>
                        <VenueMap venue={selectedFlyer.venue} />
                      </View>
                    </View>
                  </View>
                </ScrollView>

                <View style={styles.modalActionWrap}>
                  {selectedFlyer.sourceUrl && (
                    <TouchableOpacity
                      style={styles.modalActionButton}
                      onPress={() => openSource(selectedFlyer.sourceUrl)}
                    >
                      <Text style={styles.modalActionText}>View Event</Text>
                      <ArrowRight size={16} color="#fff" />
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={styles.modalSecondaryButton}
                    onPress={() => openInMapsApp(selectedFlyer.venue)}
                  >
                    <Text style={styles.modalSecondaryText}>Open in Google Maps</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: '#e7e5e4',
  },
  appFrame: {
    flex: 1,
    width: '100%',
    maxWidth: APP_MAX_WIDTH,
    backgroundColor: '#fafafa',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 14,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#ecebea',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 3,
    color: '#18181b',
    fontFamily: 'PlayfairDisplay_700Bold',
  },
  headerTitleMuted: {
    color: '#a1a1aa',
  },
  headerSubtitle: {
    marginTop: 2,
    fontSize: 10,
    color: '#71717a',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  iconButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#ecebea',
    borderRadius: 20,
  },
  scrollContent: {
    paddingBottom: 104,
  },
  categoryScroll: {
    backgroundColor: '#fff',
  },
  categoryContent: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f4f4f5',
  },
  categoryButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#e4e4e7',
    borderRadius: 999,
    backgroundColor: '#fff',
  },
  categoryButtonActive: {
    backgroundColor: '#18181b',
    borderColor: '#18181b',
  },
  categoryText: {
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: '#71717a',
  },
  categoryTextActive: {
    color: '#fff',
    fontWeight: '700',
  },
  featuredSection: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 20,
    backgroundColor: '#fff',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sectionKicker: {
    marginBottom: 4,
    fontSize: 10,
    letterSpacing: 2,
    textTransform: 'uppercase',
    fontWeight: '700',
    color: '#71717a',
  },
  sectionTitle: {
    fontSize: 18,
    color: '#18181b',
    fontFamily: 'PlayfairDisplay_700Bold',
  },
  sectionCount: {
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: '#a1a1aa',
  },
  featuredImageWrap: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#111113',
    overflow: 'hidden',
  },
  featuredImage: {
    width: '100%',
    height: '100%',
  },
  featuredGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '64%',
  },
  featuredTextBox: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 22,
  },
  featuredCategory: {
    fontSize: 10,
    letterSpacing: 2,
    textTransform: 'uppercase',
    color: '#d4d4d8',
    marginBottom: 8,
  },
  featuredTitle: {
    fontSize: 25,
    fontFamily: 'PlayfairDisplay_700Bold',
    color: '#fff',
    marginBottom: 10,
    lineHeight: 30,
  },
  featuredVenueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  featuredVenue: {
    flex: 1,
    fontSize: 13,
    color: '#d4d4d8',
  },
  gridSection: {
    paddingHorizontal: GRID_PADDING,
    paddingVertical: 22,
    backgroundColor: '#fafafa',
  },
  plainSection: {
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#f4f4f5',
  },
  pageTitle: {
    fontSize: 30,
    lineHeight: 34,
    color: '#18181b',
    fontFamily: 'PlayfairDisplay_700Bold',
  },
  pageIntro: {
    marginTop: 10,
    fontSize: 14,
    lineHeight: 21,
    color: '#52525b',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 14,
  },
  gridItem: {
    width: CARD_WIDTH,
  },
  gridImageWrap: {
    width: '100%',
    aspectRatio: 0.72,
    backgroundColor: '#e7e5e4',
    overflow: 'hidden',
    outlineStyle: 'none',
  },
  gridImageWrapEnded: {
    opacity: 0.82,
  },
  gridImage: {
    width: '100%',
    height: '100%',
    backgroundColor: '#e7e5e4',
  },
  endedOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(250,250,250,0.28)',
  },
  soldOutText: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
    backgroundColor: 'rgba(255,255,255,0.16)',
    color: 'rgba(255,255,255,0.74)',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 2.2,
    textTransform: 'uppercase',
  },
  cardSaveButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.42)',
  },
  gridCategory: {
    fontSize: 9,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: '#71717a',
    marginBottom: 5,
  },
  gridTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#18181b',
    marginBottom: 4,
    lineHeight: 17,
  },
  gridVenue: {
    fontSize: 12,
    lineHeight: 16,
    color: '#71717a',
  },
  gridPrice: {
    marginTop: 5,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700',
    color: '#18181b',
  },
  gridStatus: {
    marginTop: 3,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: '#71717a',
  },
  gridStatusEnded: {
    color: '#991b1b',
    fontWeight: '700',
  },
  freeTicketText: {
    color: '#166534',
  },
  imagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e7e5e4',
  },
  imagePlaceholderText: {
    fontSize: 12,
    letterSpacing: 2,
    color: '#71717a',
    fontFamily: 'PlayfairDisplay_700Bold',
  },
  emptyState: {
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 42,
  },
  emptyStateTitle: {
    marginTop: 12,
    fontSize: 13,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    fontWeight: '700',
    color: '#18181b',
    textAlign: 'center',
  },
  emptyStateBody: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 19,
    color: '#71717a',
    textAlign: 'center',
  },
  bottomNav: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 20 : 12,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e4e4e7',
  },
  navItem: {
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  navIconWrap: {
    width: 38,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
  },
  navIconActiveWrap: {
    backgroundColor: '#f4f4f5',
  },
  navLabel: {
    fontSize: 10,
    letterSpacing: 1.3,
    textTransform: 'uppercase',
    color: '#a1a1aa',
  },
  navLabelActive: {
    fontWeight: '700',
    color: '#18181b',
  },
  profileHero: {
    margin: 20,
    padding: 24,
    minHeight: 260,
    justifyContent: 'flex-end',
    backgroundColor: '#18181b',
  },
  profileLogo: {
    color: '#fff',
    fontSize: 26,
    letterSpacing: 3,
    fontFamily: 'PlayfairDisplay_700Bold',
  },
  profileTitle: {
    marginTop: 16,
    color: '#fff',
    fontSize: 28,
    lineHeight: 32,
    fontFamily: 'PlayfairDisplay_700Bold',
  },
  profileBody: {
    marginTop: 12,
    color: '#d4d4d8',
    fontSize: 14,
    lineHeight: 21,
  },
  profileStats: {
    marginHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 18,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ecebea',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 22,
    color: '#18181b',
    fontFamily: 'PlayfairDisplay_700Bold',
  },
  statLabel: {
    marginTop: 3,
    fontSize: 10,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color: '#71717a',
  },
  statDivider: {
    width: 1,
    height: 38,
    backgroundColor: '#ecebea',
  },
  modalOverlay: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: 'rgba(24,24,27,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    width: '100%',
    maxWidth: APP_MAX_WIDTH,
    height: SCREEN_HEIGHT,
    backgroundColor: '#fff',
  },
  modalHeaderBar: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 44 : 24,
    left: 0,
    right: 0,
    zIndex: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  modalHeaderActions: {
    flexDirection: 'row',
    gap: 8,
  },
  modalHeaderButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.34)',
    borderRadius: 21,
  },
  modalScroll: {
    paddingBottom: 166,
  },
  modalImageWrap: {
    width: '100%',
    height: Math.min(SCREEN_HEIGHT * 0.36, 320),
    backgroundColor: '#111113',
  },
  modalImage: {
    width: '100%',
    height: '100%',
  },
  modalContent: {
    backgroundColor: '#fff',
    paddingHorizontal: 22,
    paddingTop: 18,
    marginTop: -22,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
  },
  modalGrabber: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#e4e4e7',
    alignSelf: 'center',
    marginBottom: 18,
  },
  modalCategory: {
    fontSize: 10,
    letterSpacing: 2,
    textTransform: 'uppercase',
    fontWeight: '700',
    color: '#71717a',
    marginBottom: 7,
  },
  modalTitle: {
    fontSize: 29,
    lineHeight: 33,
    fontFamily: 'PlayfairDisplay_700Bold',
    color: '#18181b',
    marginBottom: 18,
  },
  infoPanel: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#ecebea',
    marginBottom: 18,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
  },
  infoIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#fafafa',
    borderWidth: 1,
    borderColor: '#ecebea',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoTextBlock: {
    flex: 1,
  },
  infoDivider: {
    height: 1,
    backgroundColor: '#ecebea',
    marginLeft: 62,
  },
  infoLabel: {
    fontSize: 10,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: '#a1a1aa',
    marginBottom: 3,
  },
  infoValue: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: '#18181b',
  },
  infoHint: {
    marginTop: 4,
    fontSize: 11,
    lineHeight: 15,
    color: '#71717a',
  },
  statusPill: {
    alignSelf: 'flex-start',
    marginTop: 9,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#d4d4d8',
    backgroundColor: '#fafafa',
  },
  statusPillEnded: {
    borderColor: '#fecaca',
    backgroundColor: '#fef2f2',
  },
  statusPillText: {
    fontSize: 10,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    fontWeight: '700',
    color: '#52525b',
  },
  statusPillTextEnded: {
    color: '#991b1b',
  },
  aboutSection: {
    marginTop: 14,
    marginBottom: 8,
  },
  aboutHeading: {
    fontSize: 10,
    letterSpacing: 2,
    textTransform: 'uppercase',
    fontWeight: '700',
    color: '#18181b',
    marginBottom: 10,
  },
  aboutText: {
    fontSize: 14,
    lineHeight: 22,
    color: '#52525b',
  },
  mapWrap: {
    width: '100%',
    height: 204,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e4e4e7',
    backgroundColor: '#f4f4f5',
  },
  modalActionWrap: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: Platform.OS === 'ios' ? 24 : 16,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#ecebea',
    gap: 10,
  },
  modalActionButton: {
    width: '100%',
    minHeight: 50,
    backgroundColor: '#000',
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modalActionText: {
    color: '#fff',
    fontSize: 12,
    letterSpacing: 2,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  modalSecondaryButton: {
    width: '100%',
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#18181b',
    backgroundColor: '#fff',
  },
  modalSecondaryText: {
    color: '#18181b',
    fontSize: 11,
    letterSpacing: 1.7,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
});
