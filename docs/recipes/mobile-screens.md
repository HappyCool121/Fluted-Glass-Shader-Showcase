# Mobile App Screens Recipe (React Native / Expo, SwiftUI, Flutter, Mobile Web)

For native iOS and Android screens (onboarding flows, splash screens, paywalls, virtual membership/fintech cards, and profile headers), the highest-craft, lowest-battery pattern is a **pre-rendered True Seamless Loop H.264 MP4 paired with an exact frame-0 PNG poster** generated directly from this repo's CLI renderer.

> **Why pre-rendered seamless MP4 beats WebView WebGL on mobile**: Hardware H.264 decoders (`AVPlayer` on iOS, `ExoPlayer` on Android) run at 30–60fps with ~1% CPU/battery, zero WebView cold-start white flash, and instant first-frame continuity when paired with a frame-0 poster.

---

## 1. Render Mobile Assets from the CLI

Generate crisp 9:16 vertical assets (or custom iPhone/Android dimensions) directly from this repository:

```bash
# Full-screen mobile onboarding / splash loop (1080x1920, 6s seamless loop)
bun run render-asset -- --preset rose_pearl --size vert_1080p --format mp4 --duration 6 --fps 30 --loop --crf 20 --out ./assets/fluted-onboarding.mp4

# Exact frame-0 instant poster (eliminates black frame before video starts)
bun run render-asset -- --preset rose_pearl --size vert_1080p --format png --time 0 --out ./assets/fluted-onboarding-poster.png

# Compact fintech / membership card background (1080x680)
bun run render-asset -- --preset lagoon_iris --width 1080 --height 680 --format png --time 1.4 --out ./assets/card-bg.png
```

### Mobile Screen Art-Direction Tips
- **Top Safe Area**: Keep status bar text legible—pair dark-ink presets (`rose_pearl`, `arctic_prism`, `mint_sky`, `solar_peach`) with dark status bar content, or add a subtle top vignette for white status bars.
- **Bottom Action Sheet Composition**: Let the fluted glass breathe across the top 55–65% of the screen, and anchor onboarding copy + primary CTA inside a crisp translucent bottom sheet (`borderTopLeftRadius: 32`, `borderTopRightRadius: 32`, `rgba(255,255,255,0.88)`).
- **File Size Budget**: A 6-second `720×1280` (`--size vert_720p`) or `1080×1920` (`--size vert_1080p`) seamless loop at `--fps 30 --crf 22` is typically only **1.5–4 MB**—small enough to bundle directly inside the app binary with zero network latency!

---

## 2. React Native / Expo (`expo-video`)

```tsx
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';

const videoSource = require('../assets/fluted-onboarding.mp4');
const posterSource = require('../assets/fluted-onboarding-poster.png');

export function OnboardingScreen({ onContinue }: { onContinue: () => void }) {
  const player = useVideoPlayer(videoSource, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });

  return (
    <View style={styles.root}>
      {/* Instant first-frame poster beneath hardware video layer */}
      <Image source={posterSource} style={StyleSheet.absoluteFill} resizeMode="cover" />

      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
        allowsPictureInPicture={false}
      />

      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View style={styles.topBadge}>
          <Text style={styles.topBadgeText}>STUDIO EDITION</Text>
        </View>

        <View style={styles.sheet}>
          <Text style={styles.title}>Calm focus, shaped in light.</Text>
          <Text style={styles.body}>
            A tactile daily space designed around clarity, rhythm, and zero clutter.
          </Text>
          <Pressable style={styles.cta} onPress={onContinue}>
            <Text style={styles.ctaLabel}>Get Started</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F46FA4' },
  overlay: { flex: 1, justifyContent: 'space-between', padding: 20 },
  topBadge: {
    alignSelf: 'center',
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
  },
  topBadgeText: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2, color: '#1E1B4B' },
  sheet: {
    borderRadius: 28,
    padding: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    shadowColor: '#1E1B4B',
    shadowOpacity: 0.14,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
  },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6, color: '#0F172A' },
  body: { marginTop: 10, fontSize: 15, lineHeight: 22, color: '#475569' },
  cta: {
    marginTop: 22,
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0F172A',
  },
  ctaLabel: { fontSize: 16, fontWeight: '600', color: '#FFFFFF' },
});
```

---

## 3. SwiftUI (iOS — Seamless `AVPlayerLooper` + `.ultraThinMaterial`)

```swift
import AVFoundation
import SwiftUI

struct LoopingFlutedVideoView: UIViewRepresentable {
    let resourceName: String

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> PlayerContainerView {
        let view = PlayerContainerView()
        guard let url = Bundle.main.url(forResource: resourceName, withExtension: "mp4") else {
            return view
        }
        let item = AVPlayerItem(url: url)
        let player = AVQueuePlayer(playerItem: item)
        player.isMuted = true
        player.actionAtItemEnd = .none
        context.coordinator.looper = AVPlayerLooper(player: player, templateItem: item)
        view.playerLayer.player = player
        view.playerLayer.videoGravity = .resizeAspectFill
        player.play()
        return view
    }

    func updateUIView(_ uiView: PlayerContainerView, context: Context) {}

    final class Coordinator {
        var looper: AVPlayerLooper?
    }

    final class PlayerContainerView: UIView {
        override static var layerClass: AnyClass { AVPlayerLayer.self }
        var playerLayer: AVPlayerLayer { layer as! AVPlayerLayer }
    }
}

struct FlutedPaywallScreen: View {
    var body: some View {
        ZStack(alignment: .bottom) {
            Image("fluted-onboarding-poster")
                .resizable()
                .scaledToFill()
                .ignoresSafeArea()

            LoopingFlutedVideoView(resourceName: "fluted-onboarding")
                .ignoresSafeArea()

            VStack(alignment: .leading, spacing: 14) {
                Text("Unlock Pro Studio")
                    .font(.system(size: 30, weight: .bold, design: .rounded))
                Text("Unlimited scenes, 4K exports, and custom optical glass profiles.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                Button(action: {}) {
                    Text("Continue")
                        .font(.headline)
                        .frame(maxWidth: .infinity)
                        .frame(height: 54)
                        .background(Color.primary)
                        .foregroundStyle(Color(uiColor: .systemBackground))
                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
                .padding(.top, 8)
            }
            .padding(24)
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 30, style: .continuous))
            .padding(.horizontal, 16)
            .padding(.bottom, 12)
        }
    }
}
```

---

## 4. Flutter (`video_player`)

```dart
import 'package:flutter/material.dart';
import 'package:video_player/video_player.dart';

class FlutedMobileBackdrop extends StatefulWidget {
  final String videoAsset;
  final String posterAsset;
  final Widget child;

  const FlutedMobileBackdrop({
    super.key,
    required this.videoAsset,
    required this.posterAsset,
    required this.child,
  });

  @override
  State<FlutedMobileBackdrop> createState() => _FlutedMobileBackdropState();
}

class _FlutedMobileBackdropState extends State<FlutedMobileBackdrop> {
  late final VideoPlayerController _controller;

  @override
  void initState() {
    super.initState();
    _controller = VideoPlayerController.asset(widget.videoAsset)
      ..setLooping(true)
      ..setVolume(0)
      ..initialize().then((_) {
        if (!mounted) return;
        setState(() {});
        _controller.play();
      });
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      fit: StackFit.expand,
      children: [
        Image.asset(widget.posterAsset, fit: BoxFit.cover),
        if (_controller.value.isInitialized)
          FittedBox(
            fit: BoxFit.cover,
            child: SizedBox(
              width: _controller.value.size.width,
              height: _controller.value.size.height,
              child: VideoPlayer(_controller),
            ),
          ),
        widget.child,
      ],
    );
  }
}
```

---

## 5. Live Native Shader Porting Notes (Metal / AGSL / SkSL)

If you specifically need interactive **real-time** shader control inside a native app (e.g. reacting to accelerometer tilt or touch drag), port Pass 1 (`BACKDROP_FRAGMENT_SHADER`) and Pass 2 (`FLUTED_GLASS_FRAGMENT_SHADER`) from [`src/flutedShader.js`](../../src/flutedShader.js):

- **SwiftUI (iOS 17+)**: Use `.layerEffect(ShaderLibrary.flutedGlass(...))` in Metal (`.metal`), passing the SwiftUI view or a Metal backdrop texture as the Pass 1 input.
- **Flutter**: Compile GLSL to Impeller `FragmentProgram` (`shaders/fluted_glass.frag`) or render Pass 1 into an `Image` / `BackdropFilter.shader`.
- **Android Jetpack Compose (API 33+)**: Port `FLUTED_GLASS_FRAGMENT_SHADER` to `RuntimeShader` (AGSL) and attach via `Modifier.graphicsLayer { renderEffect = RenderEffect.createRuntimeShaderEffect(...) }`.
- **Key coordinate mapping**: In `src/flutedShader.js`, Pass 2 normalizes screen coordinates to `p = (vUv - 0.5) * vec2(u_aspect, 1.0)` and computes `u_freq = fluteCount / max(0.5, computeEffectiveAspect(w, h) * cos(angleRad))`. Keep that exact `computeEffectiveAspect` clamp (`[1.25, 4.2]`) so portrait `9:16` phones maintain chunky architectural ribs.
