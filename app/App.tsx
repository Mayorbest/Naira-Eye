import { StatusBar } from 'expo-status-bar';
import NoteReaderScreen from './src/screens/NoteReaderScreen';

export default function App() {
  return (
    <>
      <StatusBar hidden />
      <NoteReaderScreen />
    </>
  );
}
