const MAX_LEN=10;

export function generate(){
    const subset= '1234567890qwertyuioplaksjdhfgmznxbcv';
    const length=10;
    let id= ''
    for (let i=0;i<length;i++){
        id+=subset[Math.floor(Math.random()*subset.length)];
    }
    return id;

}