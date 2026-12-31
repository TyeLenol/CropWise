import {Component,type ReactNode} from 'react';
import {Button,Status} from './UI';

/** If a page cannot be downloaded or breaks, say so and offer a way on instead of showing an empty screen. */
export class PageBoundary extends Component<{children:ReactNode},{failed:boolean}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){
    if(!this.state.failed)return this.props.children;
    return (
      <div className="stack">
        <Status type="error">This page could not open. Check your connection, then reload.</Status>
        <Button onClick={()=>window.location.reload()}>Reload</Button>
      </div>
    );
  }
}
