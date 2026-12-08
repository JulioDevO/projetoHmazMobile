import {
  Cpu,
  Edit2,
  Moon,
  Plus,
  Search,
  Sun,
  Wrench,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../../lib/supabase";

// --- SINCRONIZADOR GLOBAL DE TEMA (CLARO / ESCURO) ---
const globalTheme = globalThis as unknown as {
  __hmazIsDark?: boolean;
  __hmazListeners?: Set<(val: boolean) => void>;
};
if (!globalTheme.__hmazListeners) {
  globalTheme.__hmazListeners = new Set();
}

function useGlobalTheme() {
  const [isDark, setIsDark] = useState<boolean>(!!globalTheme.__hmazIsDark);

  useEffect(() => {
    const listener = (novoValor: boolean) => setIsDark(novoValor);
    globalTheme.__hmazListeners!.add(listener);
    setIsDark(!!globalTheme.__hmazIsDark);
    return () => {
      globalTheme.__hmazListeners!.delete(listener);
    };
  }, []);

  const toggleTheme = () => {
    const novoValor = !globalTheme.__hmazIsDark;
    globalTheme.__hmazIsDark = novoValor;
    globalTheme.__hmazListeners!.forEach((fn) => fn(novoValor));
  };

  return { isDark, toggleTheme };
}

interface Maquina {
  id: number;
  codigo?: string;
  nome: string;
  descricao?: string;
}

export default function MaquinasScreen() {
  const { isDark, toggleTheme } = useGlobalTheme();
  const [maquinas, setMaquinas] = useState<Maquina[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [busca, setBusca] = useState<string>("");

  // Estados do Modal (Criar / Editar)
  const [modalVisible, setModalVisible] = useState<boolean>(false);
  const [maquinaEditando, setMaquinaEditando] = useState<Maquina | null>(null);
  const [codigo, setCodigo] = useState<string>("");
  const [nome, setNome] = useState<string>("");
  const [descricao, setDescricao] = useState<string>("");
  const [salvando, setSalvando] = useState<boolean>(false);

  const carregarMaquinas = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("produtos")
        .select("*")
        .order("nome", { ascending: true });

      if (error) {
        console.error("Erro Supabase ao buscar produtos:", error);
        throw error;
      }

      const listaMaquinas: Maquina[] = (data || []).map((m: any) => ({
        id: m.id,
        codigo: m.codigo || `#MAC-${m.id}`,
        nome: m.nome || "Sem nome",
        descricao: m.descricao || "",
      }));

      setMaquinas(listaMaquinas);
    } catch (err: any) {
      console.error("Erro ao carregar máquinas:", err?.message || err);
      Alert.alert(
        "Erro de conexão",
        "Não foi possível carregar as máquinas do Supabase.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    carregarMaquinas();
  }, [carregarMaquinas]);

  const onRefresh = () => {
    setRefreshing(true);
    carregarMaquinas();
  };

  const abrirModal = (maquina: Maquina | null = null) => {
    if (maquina) {
      setMaquinaEditando(maquina);
      setCodigo(maquina.codigo || "");
      setNome(maquina.nome || "");
      setDescricao(maquina.descricao || "");
    } else {
      setMaquinaEditando(null);
      setCodigo("");
      setNome("");
      setDescricao("");
    }
    setModalVisible(true);
  };

  const handleSalvarMaquina = async () => {
    if (!nome.trim()) {
      Alert.alert("Campo obrigatório", "Informe o nome da máquina.");
      return;
    }

    setSalvando(true);
    try {
      const payload = {
        codigo: codigo.trim() || null,
        nome: nome.trim(),
        descricao: descricao.trim() || null,
      };

      if (maquinaEditando) {
        const { error } = await supabase
          .from("produtos")
          .update(payload)
          .eq("id", maquinaEditando.id);

        if (error) {
          console.error("Erro Supabase ao atualizar máquina:", error);
          throw error;
        }
      } else {
        const { error } = await supabase.from("produtos").insert([payload]);
        if (error) {
          console.error("Erro Supabase ao inserir máquina:", error);
          throw error;
        }
      }

      setModalVisible(false);
      await carregarMaquinas();
    } catch (err: any) {
      console.error("Erro ao salvar máquina:", err?.message || err);
      Alert.alert(
        "Erro ao salvar",
        err?.message || "Não foi possível guardar os dados da máquina.",
      );
    } finally {
      setSalvando(false);
    }
  };

  const maquinasFiltradas = maquinas.filter(
    (m) =>
      m.nome.toLowerCase().includes(busca.toLowerCase()) ||
      (m.codigo && m.codigo.toLowerCase().includes(busca.toLowerCase())) ||
      (m.descricao && m.descricao.toLowerCase().includes(busca.toLowerCase())),
  );

  // Classes dinâmicas do Tema Global
  const bgTela = isDark ? "bg-slate-950" : "bg-slate-100";
  const bgCard = isDark
    ? "bg-slate-900 border-slate-800"
    : "bg-white border-slate-200";
  const textoTitulo = isDark ? "text-white" : "text-slate-800";
  const textoSub = isDark ? "text-slate-400" : "text-slate-500";
  const bgModal = isDark ? "bg-slate-900" : "bg-white";
  const bgInput = isDark
    ? "bg-slate-800 border-slate-700 text-white"
    : "bg-slate-50 border-slate-200 text-slate-800";

  return (
    <View className={`flex-1 ${bgTela}`}>
      <View className="bg-slate-900 pt-12 pb-5 px-6 rounded-b-3xl shadow-md">
        <View className="flex-row justify-between items-center mb-4">
          <View>
            <Text className="text-slate-400 text-xs font-semibold uppercase tracking-wider">
              Catálogo de Equipamentos • Hmaz
            </Text>
            <Text className="text-white text-2xl font-bold mt-0.5">
              Máquinas
            </Text>
          </View>

          <View className="flex-row items-center gap-2.5">
            <View className="bg-blue-600/20 border border-blue-500/30 px-3 py-1.5 rounded-full">
              <Text className="text-blue-400 text-xs font-bold">
                {maquinas.length} Máquinas
              </Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={toggleTheme}
              className={`p-2 rounded-xl border ${
                isDark
                  ? "bg-amber-500/20 border-amber-500/40"
                  : "bg-slate-800 border-slate-700"
              }`}
            >
              {isDark ? (
                <Sun size={18} color="#fbbf24" />
              ) : (
                <Moon size={18} color="#94a3b8" />
              )}
            </TouchableOpacity>
          </View>
        </View>

        <View className="flex-row items-center bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5">
          <Search size={18} color="#94a3b8" />
          <TextInput
            placeholder="Pesquisar por código, nome..."
            placeholderTextColor="#64748b"
            value={busca}
            onChangeText={setBusca}
            className="flex-1 text-white text-sm ml-2.5"
          />
          {busca.length > 0 && (
            <TouchableOpacity onPress={() => setBusca("")}>
              <X size={16} color="#94a3b8" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#2563eb" />
          <Text className={`mt-3 text-sm font-medium ${textoSub}`}>
            Carregando máquinas do banco...
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#2563eb"
            />
          }
        >
          {maquinasFiltradas.length === 0 ? (
            <View
              className={`rounded-2xl p-8 items-center justify-center border border-dashed mt-4 ${
                isDark
                  ? "bg-slate-900/50 border-slate-800"
                  : "bg-white border-slate-300"
              }`}
            >
              <Cpu size={32} color="#64748b" />
              <Text className={`text-base font-semibold mt-3 ${textoTitulo}`}>
                Nenhuma máquina encontrada
              </Text>
              <Text className={`text-xs text-center mt-1 ${textoSub}`}>
                {busca
                  ? "Tente buscar por outro código ou nome."
                  : "Cadastre uma nova máquina no botão abaixo."}
              </Text>
            </View>
          ) : (
            maquinasFiltradas.map((maquina) => (
              <View
                key={maquina.id}
                className={`rounded-2xl p-4 mb-3 border shadow-sm ${bgCard}`}
              >
                <View className="flex-row justify-between items-start">
                  <View className="flex-row items-start flex-1 pr-2">
                    <View
                      className={`p-2.5 rounded-xl mr-3 ${
                        isDark ? "bg-slate-800" : "bg-blue-50"
                      }`}
                    >
                      <Wrench size={20} color="#3b82f6" />
                    </View>
                    <View className="flex-1">
                      <View className="flex-row items-center gap-2 mb-1">
                        <Text className={`text-base font-bold ${textoTitulo}`}>
                          {maquina.nome}
                        </Text>
                        {maquina.codigo ? (
                          <View className="bg-blue-500/15 px-2 py-0.5 rounded-md">
                            <Text className="text-blue-500 text-[10px] font-bold">
                              {maquina.codigo}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text className={`text-xs leading-relaxed ${textoSub}`}>
                        {maquina.descricao || "Sem descrição cadastrada"}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={() => abrirModal(maquina)}
                    className={`p-2 rounded-xl ${
                      isDark ? "bg-slate-800" : "bg-slate-100"
                    }`}
                  >
                    <Edit2 size={16} color={isDark ? "#cbd5e1" : "#475569"} />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {/* Botão Flutuante (FAB) */}
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => abrirModal()}
        className="absolute bottom-6 right-6 w-14 h-14 bg-blue-600 rounded-full items-center justify-center shadow-lg elevation-5"
      >
        <Plus color="#FFFFFF" size={28} />
      </TouchableOpacity>

      {/* Modal de Criar / Editar Máquina (Padrão idêntico ao de Clientes/Pedidos) */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          className="flex-1 justify-end bg-black/60"
        >
          <View className={`rounded-t-3xl p-6 shadow-2xl ${bgModal}`}>
            <View className="flex-row justify-between items-center mb-5">
              <View className="flex-row items-center">
                <View className="bg-blue-500/15 p-2 rounded-xl mr-3">
                  <Wrench size={20} color="#3b82f6" />
                </View>
                <Text className={`text-xl font-bold ${textoTitulo}`}>
                  {maquinaEditando ? "Editar Máquina" : "Nova Máquina"}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                className={`p-2 rounded-full ${isDark ? "bg-slate-800" : "bg-slate-100"}`}
              >
                <X size={20} color={isDark ? "#cbd5e1" : "#475569"} />
              </TouchableOpacity>
            </View>

            <Text className={`text-sm font-semibold mb-1 ${textoSub}`}>
              Código da Máquina
            </Text>
            <TextInput
              placeholder="Ex: 010 ou HM-01"
              placeholderTextColor="#64748b"
              value={codigo}
              onChangeText={setCodigo}
              className={`border rounded-xl px-4 py-3 mb-3.5 ${bgInput}`}
            />

            <Text className={`text-sm font-semibold mb-1 ${textoSub}`}>
              Nome da Máquina *
            </Text>
            <TextInput
              placeholder="Ex: Triturador HM1"
              placeholderTextColor="#64748b"
              value={nome}
              onChangeText={setNome}
              className={`border rounded-xl px-4 py-3 mb-3.5 ${bgInput}`}
            />

            <Text className={`text-sm font-semibold mb-1 ${textoSub}`}>
              Descrição / Observação
            </Text>
            <TextInput
              placeholder="Ex: Capacidade 500kg/h..."
              placeholderTextColor="#64748b"
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              value={descricao}
              onChangeText={setDescricao}
              className={`border rounded-xl px-4 py-3 mb-6 min-h-[84px] ${bgInput}`}
            />

            <View className="flex-row gap-3">
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                disabled={salvando}
                className={`flex-1 py-3.5 rounded-xl items-center ${
                  isDark ? "bg-slate-800" : "bg-slate-100"
                }`}
              >
                <Text className={`font-semibold ${textoSub}`}>Cancelar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleSalvarMaquina}
                disabled={salvando}
                className="flex-1 py-3.5 rounded-xl bg-blue-600 items-center"
              >
                <Text className="font-bold text-white">
                  {salvando
                    ? "Salvando..."
                    : maquinaEditando
                      ? "Atualizar"
                      : "Salvar Máquina"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
