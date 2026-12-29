(function(root){
  'use strict';
  const G=root.BeadGrid||require('./grid.js');
  // A small hand-drawn harbour. Each letter represents one actual bead.
  function harbour(){
    const ink={n:'#183F56',t:'#237D88',a:'#66C4BD',m:'#AFEBDA',w:'#FFFFFF',r:'#EB6246',y:'#FFBF44',o:'#F78A53',b:'#366D9C'};
    const cells=Array.from({length:28},()=>Array(39).fill(null));
    function stripe(x,y,s){
      for(const [i,c] of [...s].entries()){
        if(c===' ')continue;
        if(!(c in ink)||!cells[y]||x+i<0||x+i>=39)throw Error('sample position');
        cells[y][x+i]=ink[c];
      }
    }
    function sprite(x,y,rows){rows.forEach((r,i)=>stripe(x,y+i,r));}
    sprite(1,1,[
      '            www',
      '          wwwwwww   nn   nn',
      '         mmmmmmmmm    n n',
      '                       n'
    ]);
    sprite(28,4,[
      '    yyyy','  yyyyyyyy',' yyyyyyyyyy',' yyyyyyyyyy','yyyyyyyyyyy',
      'yyyyyyyyyyy','ooooooooooo',' ooooooooo','   ooooo'
    ]);
    sprite(22,9,['   www','  wwwww    www',' mmmmmmmmmmmmmm']);
    for(let i=0;i<9;i++){
      const left=[0,0,1,0,2,3,6,8,14][i];
      const right=[39,38,39,39,37,36,33,28,23][i];
      stripe(left,18+i,['b','t','a','t','t','a','b','t','a'][i].repeat(right-left));
    }
    stripe(19,18,'nnn  bbb   mmmm');
    stripe(5,19,'aaaammmm       www    yyy');
    stripe(4,21,'nnb  mmmm      mm     www');
    stripe(7,23,'mmmm   nnn     ww    mm');
    stripe(13,24,'twwt   aaann');
    stripe(17,25,'mm    mm');
    stripe(0,17,'  nnn   nnnnnnn');
    sprite(0,19,[' nnnnnnnnnnnnnnn','nntttttnnnnttnnnnn','  nnbbbbnnnnttttnnn','      nnnnnnnbbbnn']);
    sprite(3,1,[
      '     n',
      '    rnn',
      '   rrrrn',
      '  nnnnnnn',
      '  nwywywn',
      '  nyyyyon',
      ' nnnnnnnnn',
      '  nrrrrrn',
      '  nwwwwwn',
      '  nwwnnwn',
      '  nwwwwwn',
      ' nrrrrrrrn',
      ' nrrrrrrrn',
      ' nwwwwwwwn',
      ' nwwnnnwwn',
      ' nwwnnnwwn',
      ' nwwnnnwwn',
      'nnnnnnnnnnn'
    ]);
    sprite(20,10,[
      '     nrrr',
      '    wnrr',
      '   wwnw',
      '  wwwnww',
      ' wwwwnwww',
      'wwwwwnwwww',
      '  nnnnnnn',
      ' nrrrrrrrrn',
      '  noooooon',
      '   nnnnnn'
    ]);
    stripe(30,20,'wwww');
    stripe(15,27,'ttaa');
    return G.validate({width:39,height:28,cells:cells.flat(),brand:'',codes:[]});
  }
  const api={harbour};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.BeadSample=api;
})(globalThis);
