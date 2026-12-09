import { Tabs } from 'expo-router';
import { GlassTabBar } from '../../components/glass-tab-bar';

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <GlassTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início' }} />
      <Tabs.Screen name="pedidos" options={{ title: 'Kanban' }} />
      <Tabs.Screen name="maquinas" options={{ title: 'Máquinas' }} />
      <Tabs.Screen name="clientes" options={{ title: 'Clientes' }} />
    </Tabs>
  );
}
