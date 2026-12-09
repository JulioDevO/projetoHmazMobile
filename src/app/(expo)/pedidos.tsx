import * as Haptics from "expo-haptics";
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  Edit2,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  User,
} from "lucide-react-native";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import {
  GestureDetector,
  ScrollView,
  useExclusiveGestures,
  usePanGesture,
  useTapGesture,
  type PanGestureActiveEvent,
  type PanGestureEvent,
} from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { PedidoFormModal, type Opcao } from "../../components/pedido-form-modal";
import { useGlobalTheme } from "../../hooks/use-hmaz-theme";
import { supabase } from "../../lib/supabase";

type EtapaPedido =
  | "A Fazer"
  | "Em Produção"
  | "Revisão"
  | "Concluído"
  | "Descartado";

interface Pedido {
  id: number;
  codigo: string;
  maquina: string;
  cliente: string;
  quantidade: number;
  valorTotal: number;
  dataCriacao: string;
  etapa: EtapaPedido;
  observacao?: string;
}

const COLUNAS: {
  id: EtapaPedido;
  corTopo: string;
  corBadge: string;
  corTexto: string;
}[] = [
  { id: "A Fazer", corTopo: "border-t-zinc-500", corBadge: "bg-zinc-500/20", corTexto: "text-zinc-400" },
  { id: "Em Produção", corTopo: "border-t-blue-500", corBadge: "bg-blue-500/20", corTexto: "text-blue-500" },
  { id: "Revisão", corTopo: "border-t-amber-500", corBadge: "bg-amber-500/20", corTexto: "text-amber-500" },
  { id: "Concluído", corTopo: "border-t-emerald-500", corBadge: "bg-emerald-500/20", corTexto: "text-emerald-500" },
  { id: "Descartado", corTopo: "border-t-rose-500", corBadge: "bg-rose-500/20", corTexto: "text-rose-500" },
];

const FLUXO: EtapaPedido[] = ["A Fazer", "Em Produção", "Revisão", "Concluído"];

function normalizarStatusBancoParaInterface(statusBanco: string): EtapaPedido {
  if (!statusBanco) return "A Fazer";
  switch (statusBanco.toLowerCase()) {
    case "em producao":
    case "em produção":
    case "produção":
    case "producao":
      return "Em Produção";
    case "revisao":
    case "revisão":
      return "Revisão";
    case "concluido":
    case "concluído":
      return "Concluído";
    case "cancelado":
    case "descartado":
    case "descartados":
      return "Descartado";
    default:
      return "A Fazer";
  }
}

const formatarMoeda = (valor: number) =>
  valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const ESPACO_COLUNA = 16;
const BORDA_AUTO_ROLAGEM = 48;
const INTERVALO_AUTO_ROLAGEM = 450;

type PanGestureEndEvent = PanGestureEvent & { canceled: boolean };
type Arraste = { pedido: Pedido; offsetX: number; offsetY: number };

export default function PedidosScreen() {
  const { isDark, toggleTheme } = useGlobalTheme();
  const { width: larguraTela } = useWindowDimensions();
  const larguraColuna = Math.min(larguraTela * 0.85, 340);
  const passoColuna = larguraColuna + ESPACO_COLUNA;

  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [listaClientes, setListaClientes] = useState<Opcao[]>([]);
  const [listaProdutos, setListaProdutos] = useState<Opcao[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cardExpandidoId, setCardExpandidoId] = useState<number | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [pedidoEditando, setPedidoEditando] = useState<Pedido | null>(null);
  const [aberturaModal, setAberturaModal] = useState(0);

  // --- Estado do arrastar e soltar ---
  const [pedidoArrastado, setPedidoArrastado] = useState<Pedido | null>(null);
  const [colunaAlvo, setColunaAlvo] = useState<number | null>(null);
  const arraste = useRef<Arraste | null>(null);
  const colunaAlvoRef = useRef<number | null>(null);
  const rolagemX = useRef(0);
  const ultimaAutoRolagem = useRef(0);
  const origemTela = useRef({ x: 0, y: 0 });
  const telaRef = useRef<ComponentRef<typeof View>>(null);
  const quadroRef = useRef<any>(null);

  const fantasmaX = useSharedValue(0);
  const fantasmaY = useSharedValue(0);
  const fantasmaEscala = useSharedValue(1);

  const carregarDados = useCallback(async () => {
    try {
      const [resPedidos, resClientes, resProdutos] = await Promise.all([
        supabase.from("pedidos").select("*").order("created_at", { ascending: false }),
        supabase.from("clientes").select("*").order("nome", { ascending: true }),
        supabase.from("produtos").select("id, nome").order("nome", { ascending: true }),
      ]);

      if (resPedidos.error) throw resPedidos.error;

      setPedidos(
        (resPedidos.data || []).map((p: any) => ({
          id: p.id,
          codigo: `PED-${p.id}`,
          maquina: p.produto || p.maquina || "Produto não definido",
          cliente: p.cliente || "Cliente não definido",
          quantidade: Number(p.quantidade) || 1,
          valorTotal: Number(p.valor_total || p.valorTotal) || 0,
          dataCriacao: p.created_at
            ? new Date(p.created_at).toLocaleDateString("pt-BR")
            : "Sem data",
          etapa: normalizarStatusBancoParaInterface(p.status),
          observacao: p.observacao || "",
        })),
      );

      if (!resClientes.error) {
        setListaClientes(
          (resClientes.data || []).map((c: any) => ({
            id: c.id,
            nome: c.nome || c.razao_social || c.nome_fantasia || c.cliente || "Sem nome",
          })),
        );
      }

      if (!resProdutos.error) {
        setListaProdutos(
          (resProdutos.data || []).map((m: any) => ({ id: m.id, nome: m.nome || "Sem nome" })),
        );
      }
    } catch (err: any) {
      console.error("Erro ao carregar dados do Kanban:", err?.message);
      Alert.alert("Erro de conexão", "Não foi possível carregar os pedidos.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  const onRefresh = () => {
    setRefreshing(true);
    carregarDados();
  };

  const moverPedido = async (id: number, novaEtapa: EtapaPedido) => {
    const anterior = pedidos.find((p) => p.id === id);
    if (!anterior || anterior.etapa === novaEtapa) return;

    setPedidos((prev) => prev.map((p) => (p.id === id ? { ...p, etapa: novaEtapa } : p)));

    const { error } = await supabase.from("pedidos").update({ status: novaEtapa }).eq("id", id);
    if (error) {
      console.error("Erro ao atualizar etapa:", error.message);
      Alert.alert("Erro", "Não foi possível mudar a etapa. O quadro foi recarregado.");
      carregarDados();
    }
  };

  const avancarEtapa = (pedido: Pedido) => {
    const i = FLUXO.indexOf(pedido.etapa);
    if (i >= 0 && i < FLUXO.length - 1) moverPedido(pedido.id, FLUXO[i + 1]);
  };

  const alternarDescarte = (pedido: Pedido) =>
    moverPedido(pedido.id, pedido.etapa === "Descartado" ? "A Fazer" : "Descartado");

  const abrirModal = (pedido: Pedido | null) => {
    setPedidoEditando(pedido);
    setAberturaModal((n) => n + 1);
    setModalVisible(true);
  };

  // --- Arrastar e soltar entre colunas ---
  const colunaNaPosicao = (absoluteX: number) => {
    const xNoQuadro = absoluteX + rolagemX.current - ESPACO_COLUNA + ESPACO_COLUNA / 2;
    return Math.min(COLUNAS.length - 1, Math.max(0, Math.floor(xNoQuadro / passoColuna)));
  };

  const iniciarArraste = (pedido: Pedido, e: PanGestureActiveEvent) => {
    arraste.current = { pedido, offsetX: e.x, offsetY: e.y };
    fantasmaX.value = e.absoluteX - e.x - origemTela.current.x;
    fantasmaY.value = e.absoluteY - e.y - origemTela.current.y;
    fantasmaEscala.value = withSpring(1.04, { damping: 14 });
    const indice = COLUNAS.findIndex((c) => c.id === pedido.etapa);
    colunaAlvoRef.current = indice;
    setColunaAlvo(indice);
    setPedidoArrastado(pedido);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const moverArraste = (e: PanGestureActiveEvent) => {
    const atual = arraste.current;
    if (!atual) return;
    fantasmaX.value = e.absoluteX - atual.offsetX - origemTela.current.x;
    fantasmaY.value = e.absoluteY - atual.offsetY - origemTela.current.y;

    // Rola o quadro sozinho quando o dedo encosta na borda da tela
    const agora = Date.now();
    if (agora - ultimaAutoRolagem.current > INTERVALO_AUTO_ROLAGEM) {
      const colunaVisivel = Math.round(rolagemX.current / passoColuna);
      let destino: number | null = null;
      if (e.absoluteX > larguraTela - BORDA_AUTO_ROLAGEM) destino = colunaVisivel + 1;
      if (e.absoluteX < BORDA_AUTO_ROLAGEM) destino = colunaVisivel - 1;
      if (destino !== null && destino >= 0 && destino < COLUNAS.length) {
        ultimaAutoRolagem.current = agora;
        rolagemX.current = destino * passoColuna;
        quadroRef.current?.scrollTo({ x: rolagemX.current, animated: true });
      }
    }

    const indice = colunaNaPosicao(e.absoluteX);
    if (indice !== colunaAlvoRef.current) {
      colunaAlvoRef.current = indice;
      setColunaAlvo(indice);
      Haptics.selectionAsync();
    }
  };

  const soltarArraste = (e: PanGestureEndEvent) => {
    const atual = arraste.current;
    if (!atual) return;
    arraste.current = null;
    fantasmaEscala.value = 1;
    const destino = COLUNAS[colunaNaPosicao(e.absoluteX)].id;
    setPedidoArrastado(null);
    setColunaAlvo(null);
    colunaAlvoRef.current = null;
    // Arraste interrompido pelo sistema (ligação, notificação...) não muda nada
    if (!e.canceled && destino !== atual.pedido.etapa) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      moverPedido(atual.pedido.id, destino);
    }
  };

  const estiloFantasma = useAnimatedStyle(() => ({
    transform: [
      { translateX: fantasmaX.value },
      { translateY: fantasmaY.value },
      { scale: fantasmaEscala.value },
      { rotate: "-2deg" },
    ],
  }));

  const arrastando = pedidoArrastado !== null;

  // Classes dinâmicas do tema
  const bgTela = isDark ? "bg-slate-950" : "bg-slate-100";
  const bgColuna = isDark ? "bg-slate-900 border-slate-800" : "bg-slate-200/80 border-slate-200";
  const textoTitulo = isDark ? "text-white" : "text-slate-800";
  const textoSub = isDark ? "text-slate-400" : "text-slate-500";

  return (
    <View
      ref={telaRef}
      onLayout={() =>
        telaRef.current?.measureInWindow((x, y) => {
          origemTela.current = { x, y };
        })
      }
      className={`flex-1 ${bgTela}`}
    >
      {/* Cabeçalho */}
      <View className="bg-slate-900 pt-12 pb-5 px-6 rounded-b-3xl shadow-md">
        <View className="flex-row justify-between items-center">
          <View>
            <Text className="text-slate-400 text-xs font-semibold uppercase tracking-wider">
              Chão de Fábrica • Hmaz
            </Text>
            <Text className="text-white text-2xl font-bold mt-0.5">Quadro Kanban</Text>
          </View>

          <View className="flex-row items-center gap-2.5">
            <View className="bg-blue-600/20 border border-blue-500/30 px-3 py-1.5 rounded-full">
              <Text className="text-blue-400 text-xs font-bold">{pedidos.length} pedidos</Text>
            </View>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={toggleTheme}
              accessibilityLabel={isDark ? "Usar tema claro" : "Usar tema escuro"}
              className={`p-2 rounded-xl border ${
                isDark ? "bg-amber-500/20 border-amber-500/40" : "bg-slate-800 border-slate-700"
              }`}
            >
              {isDark ? <Sun size={18} color="#fbbf24" /> : <Moon size={18} color="#94a3b8" />}
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#2563eb" />
          <Text className={`mt-3 text-sm font-medium ${textoSub}`}>Carregando pedidos...</Text>
        </View>
      ) : (
        <ScrollView
          ref={quadroRef}
          horizontal
          scrollEnabled={!arrastando}
          showsHorizontalScrollIndicator={false}
          snapToInterval={passoColuna}
          decelerationRate="fast"
          scrollEventThrottle={16}
          onScroll={(e) => {
            rolagemX.current = e.nativeEvent.contentOffset.x;
          }}
          contentContainerStyle={{
            paddingHorizontal: ESPACO_COLUNA,
            paddingTop: 16,
            paddingBottom: 110,
          }}
        >
          {COLUNAS.map((coluna, indiceColuna) => {
            const pedidosDaColuna = pedidos.filter((p) => p.etapa === coluna.id);
            const destacada =
              arrastando && colunaAlvo === indiceColuna && pedidoArrastado?.etapa !== coluna.id;

            return (
              <View
                key={coluna.id}
                style={{ width: larguraColuna }}
                className={`rounded-2xl mr-4 p-3.5 border border-t-4 ${coluna.corTopo} ${
                  destacada
                    ? isDark
                      ? "bg-blue-500/15 border-blue-500"
                      : "bg-blue-100 border-blue-400"
                    : bgColuna
                }`}
              >
                <View className="flex-row justify-between items-center mb-3 px-1">
                  <Text className={`text-base font-bold ${textoTitulo}`}>{coluna.id}</Text>
                  <View className={`px-2.5 py-0.5 rounded-full ${coluna.corBadge}`}>
                    <Text className={`text-xs font-bold ${coluna.corTexto}`}>
                      {pedidosDaColuna.length}
                    </Text>
                  </View>
                </View>

                <ScrollView
                  scrollEnabled={!arrastando}
                  showsVerticalScrollIndicator={false}
                  refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2563eb" />
                  }
                >
                  {pedidosDaColuna.length === 0 ? (
                    <View
                      className={`rounded-xl p-6 items-center justify-center border border-dashed mt-2 ${
                        destacada
                          ? "border-blue-400 bg-blue-500/10"
                          : isDark
                            ? "bg-slate-800/40 border-slate-700"
                            : "bg-white/60 border-slate-300"
                      }`}
                    >
                      <Text className="text-slate-400 text-sm font-medium">
                        {arrastando ? "Solte aqui" : "Arraste um pedido para cá"}
                      </Text>
                    </View>
                  ) : (
                    pedidosDaColuna.map((pedido) => (
                      <CartaoPedido
                        key={pedido.id}
                        pedido={pedido}
                        isDark={isDark}
                        expandido={cardExpandidoId === pedido.id}
                        esmaecido={pedidoArrastado?.id === pedido.id}
                        onAlternar={() =>
                          setCardExpandidoId((atual) => (atual === pedido.id ? null : pedido.id))
                        }
                        onIniciarArraste={iniciarArraste}
                        onMoverArraste={moverArraste}
                        onSoltar={soltarArraste}
                        onAvancar={() => avancarEtapa(pedido)}
                        onEditar={() => abrirModal(pedido)}
                        onDescartar={() => alternarDescarte(pedido)}
                      />
                    ))
                  )}
                </ScrollView>
              </View>
            );
          })}
        </ScrollView>
      )}

      {/* Cartão que acompanha o dedo durante o arraste */}
      {pedidoArrastado && (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              left: 0,
              top: 0,
              width: larguraColuna - 28,
              shadowColor: "#000",
              shadowOpacity: 0.25,
              shadowRadius: 16,
              shadowOffset: { width: 0, height: 10 },
              elevation: 16,
            },
            estiloFantasma,
          ]}
        >
          <ConteudoCartao pedido={pedidoArrastado} isDark={isDark} expandido={false} fantasma />
        </Animated.View>
      )}

      {/* Botão de novo pedido (acima da barra de abas) */}
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => abrirModal(null)}
        accessibilityLabel="Novo pedido"
        className="absolute bottom-28 right-6 w-14 h-14 bg-blue-600 rounded-full items-center justify-center shadow-lg elevation-5"
      >
        <Plus color="#FFFFFF" size={28} />
      </TouchableOpacity>

      <PedidoFormModal
        key={aberturaModal}
        visible={modalVisible}
        isDark={isDark}
        pedido={pedidoEditando}
        clientes={listaClientes}
        produtos={listaProdutos}
        onClose={() => setModalVisible(false)}
        onClienteCriado={(c) =>
          setListaClientes((prev) =>
            [...prev, c].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
          )
        }
        onSalvo={async (id) => {
          setModalVisible(false);
          await carregarDados();
          setCardExpandidoId(id);
        }}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------

type ConteudoCartaoProps = {
  pedido: Pedido;
  isDark: boolean;
  expandido: boolean;
  fantasma?: boolean;
};

function ConteudoCartao({ pedido, isDark, expandido, fantasma }: ConteudoCartaoProps) {
  const textoTitulo = isDark ? "text-white" : "text-slate-800";
  const textoSub = isDark ? "text-slate-400" : "text-slate-500";
  const iconeCor = isDark ? "#cbd5e1" : "#475569";
  const moldura = fantasma
    ? `rounded-xl border border-blue-500 ${isDark ? "bg-slate-800" : "bg-white"}`
    : "";

  return (
    <View className={`p-4 ${moldura}`}>
      <View className="flex-row justify-between items-center mb-2">
        <Text className="text-xs font-bold text-slate-400">{pedido.codigo}</Text>
        <View className="px-2 py-0.5 rounded-md bg-emerald-500/15">
          <Text className="text-xs font-bold text-emerald-500">{formatarMoeda(pedido.valorTotal)}</Text>
        </View>
      </View>

      <View className="flex-row justify-between items-start">
        <View className="flex-1 pr-2">
          <Text className={`text-base font-bold ${textoTitulo}`}>{pedido.maquina}</Text>
          <View className="flex-row items-center mt-1">
            <User size={13} color="#64748b" />
            <Text className={`text-xs ml-1.5 font-medium ${textoSub}`}>
              {pedido.cliente} • {pedido.quantidade} un.
            </Text>
          </View>
        </View>
        {!fantasma && (
          <View className={`p-1.5 rounded-lg ${isDark ? "bg-slate-700" : "bg-slate-100"}`}>
            {expandido ? (
              <ChevronUp size={16} color={iconeCor} />
            ) : (
              <ChevronDown size={16} color={iconeCor} />
            )}
          </View>
        )}
      </View>
    </View>
  );
}

type CartaoPedidoProps = {
  pedido: Pedido;
  isDark: boolean;
  expandido: boolean;
  esmaecido: boolean;
  onAlternar: () => void;
  onIniciarArraste: (pedido: Pedido, e: PanGestureActiveEvent) => void;
  onMoverArraste: (e: PanGestureActiveEvent) => void;
  onSoltar: (e: PanGestureEndEvent) => void;
  onAvancar: () => void;
  onEditar: () => void;
  onDescartar: () => void;
};

function CartaoPedido({
  pedido,
  isDark,
  expandido,
  esmaecido,
  onAlternar,
  onIniciarArraste,
  onMoverArraste,
  onSoltar,
  onAvancar,
  onEditar,
  onDescartar,
}: CartaoPedidoProps) {
  // Segurar ~0,3 s ativa o arraste; um toque rápido abre/fecha o cartão
  const arrastar = usePanGesture({
    activateAfterLongPress: 280,
    runOnJS: true,
    onActivate: (e) => onIniciarArraste(pedido, e),
    onUpdate: (e) => onMoverArraste(e),
    onFinalize: (e) => onSoltar(e),
  });
  const tocar = useTapGesture({ runOnJS: true, onActivate: onAlternar });
  const gesto = useExclusiveGestures(arrastar, tocar);

  const textoSub = isDark ? "text-slate-400" : "text-slate-500";
  const podeAvancar = pedido.etapa !== "Concluído" && pedido.etapa !== "Descartado";
  const descartado = pedido.etapa === "Descartado";

  return (
    <View
      className={`mb-3 rounded-xl border shadow-sm ${
        isDark ? "bg-slate-800 border-slate-700" : "bg-white border-slate-100"
      }`}
      style={{ opacity: esmaecido ? 0.3 : 1 }}
    >
      <GestureDetector gesture={gesto}>
        <View
          accessible
          accessibilityRole="button"
          accessibilityLabel={`${pedido.codigo}, ${pedido.maquina}, ${pedido.cliente}`}
          accessibilityHint="Toque para ver detalhes. Segure e arraste para mudar de etapa."
          onAccessibilityTap={onAlternar}
        >
          <ConteudoCartao pedido={pedido} isDark={isDark} expandido={expandido} />
        </View>
      </GestureDetector>

      {expandido && (
        <View
          className={`mx-4 pt-3 pb-4 border-t ${isDark ? "border-slate-700" : "border-slate-100"}`}
        >
          <View className="flex-row items-center mb-2">
            <Calendar size={14} color={isDark ? "#94a3b8" : "#475569"} />
            <Text className={`text-xs ml-1.5 font-semibold ${textoSub}`}>{pedido.dataCriacao}</Text>
          </View>

          {pedido.observacao ? (
            <View className={`p-2.5 rounded-lg mb-3 ${isDark ? "bg-slate-900/70" : "bg-slate-50"}`}>
              <Text className={`text-xs leading-relaxed ${textoSub}`}>{pedido.observacao}</Text>
            </View>
          ) : null}

          <View className="flex-row gap-2 mt-1">
            {podeAvancar && (
              <TouchableOpacity
                onPress={onAvancar}
                className="flex-1 bg-blue-600 py-2.5 px-3 rounded-lg flex-row items-center justify-center"
              >
                <Text className="text-white text-xs font-bold mr-1.5">Avançar</Text>
                <ArrowRight size={14} color="#FFF" />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={onEditar}
              accessibilityLabel="Editar pedido"
              className={`py-2.5 px-3 rounded-lg items-center justify-center border ${
                isDark ? "bg-slate-700/70 border-slate-600" : "bg-slate-100 border-slate-200"
              }`}
            >
              <Edit2 size={15} color={isDark ? "#e2e8f0" : "#334155"} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onDescartar}
              accessibilityLabel={descartado ? "Restaurar pedido" : "Descartar pedido"}
              className={`py-2.5 px-3 rounded-lg flex-row items-center justify-center ${
                descartado
                  ? "bg-emerald-500/20 border border-emerald-500/30 flex-1"
                  : "bg-rose-500/15 border border-rose-500/30"
              }`}
            >
              {descartado ? (
                <>
                  <RotateCcw size={14} color="#10b981" />
                  <Text className="text-emerald-500 text-xs font-bold ml-1.5">Restaurar</Text>
                </>
              ) : (
                <Trash2 size={15} color="#f43f5e" />
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}
