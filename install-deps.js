const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

console.log('========================================');
console.log('  宿舍电费分摊计算器 - 依赖安装脚本');
console.log('========================================\n');

const backendDir = path.join(__dirname, 'backend');
const frontendDir = path.join(__dirname, 'frontend');

function installInDir(dir, name) {
  console.log(`[${name}] 正在安装依赖...`);
  
  if (!fs.existsSync(path.join(dir, 'package.json'))) {
    console.log(`[${name}] 错误: package.json 不存在`);
    return false;
  }

  try {
    console.log(`[${name}] 目录: ${dir}`);
    execSync('npm install', {
      cwd: dir,
      stdio: 'inherit',
      shell: process.platform === 'win32' ? 'cmd.exe' : undefined
    });
    console.log(`[${name}] ✓ 依赖安装成功\n`);
    return true;
  } catch (error) {
    console.log(`[${name}] ✗ 依赖安装失败`);
    console.log(error.message);
    return false;
  }
}

console.log('开始安装后端依赖...\n');
const backendOk = installInDir(backendDir, '后端');

console.log('\n开始安装前端依赖...\n');
const frontendOk = installInDir(frontendDir, '前端');

console.log('\n========================================');
if (backendOk && frontendOk) {
  console.log('  ✓ 所有依赖安装完成！');
  console.log('\n  启动方式：');
  console.log('  1. 后端: cd backend && npm start');
  console.log('  2. 前端: cd frontend && npm start');
} else {
  console.log('  ✗ 部分依赖安装失败，请检查错误信息');
}
console.log('========================================');
