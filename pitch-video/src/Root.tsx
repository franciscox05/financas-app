import { Composition } from 'remotion'
import { DEMO_DURATION, Demo } from './Demo'
import { Pitch, pitchSchemaDefaults } from './Pitch'
import { Depois } from './depois/Depois'
import { DURATION as DEPOIS_DURATION } from './depois/timeline'
import { Duas } from './duas/Duas'
import { DURATION as DUAS_DURATION, FPS as DUAS_FPS } from './duas/timeline'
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
    {/* "Duas versões": ecrã partido em dois (ver src/duas). */}
    <Composition id="Duas" component={Duas} durationInFrames={DUAS_DURATION} fps={DUAS_FPS} width={1920} height={1080} defaultProps={{ vertical: false }} />
    <Composition id="DuasVertical" component={Duas} durationInFrames={DUAS_DURATION} fps={DUAS_FPS} width={1080} height={1920} defaultProps={{ vertical: true }} />
    {/* Série "Tens um amigo assim", só vertical: episódio 1, "depois dou-te" (ver src/depois). */}
    <Composition id="Depois" component={Depois} durationInFrames={DEPOIS_DURATION} fps={60} width={1080} height={1920} defaultProps={{}} />
  </>
)
