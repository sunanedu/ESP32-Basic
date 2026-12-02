import { StyleSheet } from 'react-native';
export const pageContent = { maxWidth: 680, paddingHorizontal: 20 };
export const colors = {
  background: '#F5F8FE', text: '#182842', secondary: '#52637E', border: '#DCE6F5',
  surface: '#F3F6FC', blue: '#205CE5', blueLight: '#EAF2FF', bluePressed: '#1548BD', blueBorder: '#B3CDFD', green: '#15803D',
  greenLight: '#ECFDF1', amber: '#B45309', amberLight: '#FFFBEB', red: '#B91C1C',
};
export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, alignSelf: 'center', width: '100%', ...pageContent, paddingTop: 12, paddingBottom: 20, gap: 20 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: colors.border,
    padding: 16, elevation: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: colors.text, fontSize: 27, fontWeight: '700', letterSpacing: -0.5 },
  heading: { color: colors.text, fontSize: 17, fontWeight: '600' },
  body: { color: colors.text, fontSize: 15, lineHeight: 23 },
  secondary: { color: colors.secondary, fontSize: 13, lineHeight: 20 },
  caption: { color: colors.secondary, fontSize: 12, lineHeight: 18 },
  label: { color: colors.text, fontSize: 14, fontWeight: '600', marginBottom: 7 },
  input: { minHeight: 50, borderWidth: 1, borderColor: colors.border, borderRadius: 14,
    paddingHorizontal: 14, paddingVertical: 11, fontSize: 16, color: colors.text, backgroundColor: '#FFFFFF' },
  readonly: { backgroundColor: colors.surface, color: colors.secondary },
  error: { color: colors.red, fontSize: 13, lineHeight: 20 },
});
