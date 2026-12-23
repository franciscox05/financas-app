import { Composition } from 'remotion'
import { DEMO_DURATION, Demo } from './Demo'
import { Pitch, pitchSchemaDefaults } from './Pitch'
import { Talao } from './talao/Talao'
import { DURATION as TALAO_DURATION, FPS as TALAO_FPS } from './talao/timeline'
import { DURATION, FPS } from './timeline'

export const Root = () => (
  <>
    <Composition
      id="Pitch"
      component={Pitch}
      durationInFrames={DURATION}
      fps={FPS}
      width={1920}
      height={1080}
      defaultProps={pitchSchemaDefaults}
    />
    {/* Mesma montagem em vertical, para reels/stories. */}
    <Composition
      id="PitchVertical"
      component={Pitch}
      durationInFrames={DURATION}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={{ ...pitchSchemaDefaults, vertical: true }}
    />
    {/* Demonstração passo a passo (ecrãs de capture-demo.mjs). */}
    <Composition id="Demo" component={Demo} durationInFrames={DEMO_DURATION} fps={FPS} width={1920} height={1080} defaultProps={{ vertical: false }} />
    <Composition id="DemoVertical" component={Demo} durationInFrames={DEMO_DURATION} fps={FPS} width={1080} height={1920} defaultProps={{ vertical: true }} />
    {/* "O talão": pitch de 30 s em papel (ver src/talao). */}
    <Composition id="Talao" component={Talao} durationInFrames={TALAO_DURATION} fps={TALAO_FPS} width={1920} height={1080} defaultProps={{ vertical: false }} />
    <Composition id="TalaoVertical" component={Talao} durationInFrames={TALAO_DURATION} fps={TALAO_FPS} width={1080} height={1920} defaultProps={{ vertical: true }} />
  </>
)
