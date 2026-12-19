// Where the audio worklet's script is (vite.config.ts).
declare module 'virtual:audio-worklet' {
  const url: string;
  export default url;
}
