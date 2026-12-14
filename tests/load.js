const fs=require('fs'),path=require('path');
const P=path.join(__dirname,'..');
const A=require(P+'/js/agent.js');
const KD=require(P+'/js/data_loader.js');
// 데이터 폴더: 기본은 이 폴더의 data/. 공개용 빌드(dist_slim/data 등)를 시험하려면 KAU_DATA=<폴더>로 가리킨다.
const DATA_DIR=process.env.KAU_DATA?path.resolve(process.env.KAU_DATA):P+'/data';
function data(){ return KD.loadDirSync(DATA_DIR); }
function load(){
  const d=data();
  return A.makeAgent({corpus:d.corpus,alias:d.alias,menus:d.menus,contacts:d.contacts,now:'2026-12-14'});
}
module.exports={A,load,P,data,DATA_DIR};
