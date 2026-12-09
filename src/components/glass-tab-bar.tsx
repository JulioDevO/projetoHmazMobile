import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import * as Haptics from "expo-haptics";
import type { BottomTabBarProps } from "expo-router/tabs";
import {
  KanbanSquare,
  LayoutDashboard,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react-native";
import { useRef, useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import {
  GestureDetector,
  usePanGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import Animated, {
  FadeIn,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useGlobalTheme } from "../hooks/use-hmaz-theme";

const ICONES: Record<string, LucideIcon> = {
  index: LayoutDashboard,
  pedidos: KanbanSquare,
  maquinas: Wrench,
  clientes: Users,
};

const ALTURA_BOTAO = 46;
const PADDING_BARRA = 5;
const LARGURA_LENTE = 64;
const vidroNativo = isLiquidGlassAvailable();

/**
 * Barra de abas flutuante em vidro (estilo iOS).
 * Toque numa aba ou arraste o dedo pela barra e solte sobre a aba desejada.
 */
export function GlassTabBar({ state, descriptors, navigateToTab, insets }: BottomTabBarProps) {
  const { isDark } = useGlobalTheme();
  const [abaSobDedo, setAbaSobDedo] = useState<number | null>(null);
  const posicoes = useRef<{ x: number; largura: number }[]>([]);
  const larguraBarra = useRef(0);

  const lenteX = useSharedValue(0);
  const lenteVisivel = useSharedValue(0);

  const abaNaPosicao = (x: number) => {
    const lista = posicoes.current;
    for (let i = 0; i < lista.length; i++) {
      const p = lista[i];
      if (p && x >= p.x && x <= p.x + p.largura) return i;
    }
    if (!lista.length) return null;
    return x < lista[0].x ? 0 : lista.length - 1;
  };

  const moverLente = (x: number) => {
    const max = Math.max(PADDING_BARRA, larguraBarra.current - LARGURA_LENTE - PADDING_BARRA);
    lenteX.value = withSpring(Math.min(Math.max(x - LARGURA_LENTE / 2, PADDING_BARRA), max), {
      damping: 20,
      stiffness: 260,
    });
  };

  const atualizarDedo = (x: number) => {
    moverLente(x);
    const indice = abaNaPosicao(x);
    setAbaSobDedo((anterior) => {
      if (indice !== anterior && anterior !== null) Haptics.selectionAsync();
      return indice;
    });
  };

  const irPara = (indice: number) => {
    const rota = state.routes[indice];
    if (rota && indice !== state.index) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      navigateToTab(rota.key);
    }
  };

  // Arrastar: a lente aparece ao encostar o dedo e segue o movimento;
  // a troca de aba só acontece se o arraste chegou a começar (onDeactivate).
  const arrastar = usePanGesture({
    minDistance: 4,
    runOnJS: true,
    onBegin: (e) => {
      lenteX.value = Math.max(e.x - LARGURA_LENTE / 2, PADDING_BARRA);
      lenteVisivel.value = withTiming(1, { duration: 120 });
      atualizarDedo(e.x);
    },
    onUpdate: (e) => atualizarDedo(e.x),
    onDeactivate: (e) => {
      const indice = abaNaPosicao(e.x);
      if (!e.canceled && indice !== null) irPara(indice);
    },
    onFinalize: () => {
      lenteVisivel.value = withTiming(0, { duration: 180 });
      setAbaSobDedo(null);
    },
  });

  // Toque simples: troca direto para a aba tocada
  const tocar = useTapGesture({
    runOnJS: true,
    onActivate: (e) => {
      const indice = abaNaPosicao(e.x);
      if (indice !== null) irPara(indice);
    },
  });

  const gesto = useSimultaneousGestures(arrastar, tocar);

  const estiloLente = useAnimatedStyle(() => ({
    opacity: lenteVisivel.value,
    transform: [{ translateX: lenteX.value }, { scale: 0.9 + lenteVisivel.value * 0.15 }],
  }));

  const corInativa = isDark ? "#94a3b8" : "#64748b";
  const corPilula = isDark ? "#f8fafc" : "#0f172a";
  const corTextoPilula = isDark ? "#0f172a" : "#ffffff";

  const conteudo = (
    <>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.lente,
          { backgroundColor: isDark ? "rgba(96,165,250,0.22)" : "rgba(37,99,235,0.14)" },
          estiloLente,
        ]}
      />
      {state.routes.map((rota, i) => {
        const ativa = i === state.index;
        const sobDedo = abaSobDedo === i;
        const titulo = descriptors[rota.key]?.options.title ?? rota.name;
        const Icone = ICONES[rota.name] ?? LayoutDashboard;
        const cor = ativa ? corTextoPilula : sobDedo ? "#2563eb" : corInativa;

        return (
          <Animated.View
            key={rota.key}
            layout={LinearTransition.springify().damping(18)}
            onLayout={(e: LayoutChangeEvent) => {
              const { x, width } = e.nativeEvent.layout;
              posicoes.current[i] = { x, largura: width };
            }}
            accessible
            accessibilityRole="tab"
            accessibilityLabel={titulo}
            accessibilityState={{ selected: ativa }}
            onAccessibilityTap={() => irPara(i)}
            style={[styles.botao, ativa && { backgroundColor: corPilula, paddingHorizontal: 16 }]}
          >
            <Icone size={21} color={cor} strokeWidth={ativa ? 2.4 : 2} />
            {ativa && (
              <Animated.View entering={FadeIn.duration(220)}>
                <Text style={[styles.rotulo, { color: corTextoPilula }]} numberOfLines={1}>
                  {titulo}
                </Text>
              </Animated.View>
            )}
          </Animated.View>
        );
      })}
    </>
  );

  return (
    <View
      pointerEvents="box-none"
      style={[styles.ancora, { bottom: Math.max(insets.bottom, 12) + 4 }]}
    >
      <GestureDetector gesture={gesto}>
        <View
          onLayout={(e) => {
            larguraBarra.current = e.nativeEvent.layout.width;
          }}
          style={styles.sombra}
        >
          {vidroNativo ? (
            <GlassView
              glassEffectStyle="regular"
              colorScheme={isDark ? "dark" : "light"}
              isInteractive
              style={styles.barra}
            >
              {conteudo}
            </GlassView>
          ) : (
            <View
              style={[
                styles.barra,
                isDark ? styles.barraEscuraFallback : styles.barraClaraFallback,
              ]}
            >
              {conteudo}
            </View>
          )}
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  ancora: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
  },
  sombra: {
    borderRadius: 30,
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  barra: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    padding: PADDING_BARRA,
    borderRadius: 30,
    overflow: "hidden",
  },
  barraClaraFallback: {
    backgroundColor: "rgba(255,255,255,0.94)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(15,23,42,0.12)",
  },
  barraEscuraFallback: {
    backgroundColor: "rgba(15,23,42,0.94)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.12)",
  },
  lente: {
    position: "absolute",
    top: PADDING_BARRA,
    left: 0,
    width: LARGURA_LENTE,
    height: ALTURA_BOTAO,
    borderRadius: ALTURA_BOTAO / 2,
  },
  botao: {
    height: ALTURA_BOTAO,
    minWidth: 52,
    paddingHorizontal: 14,
    borderRadius: ALTURA_BOTAO / 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  rotulo: {
    fontSize: 13,
    fontWeight: "600",
  },
});
