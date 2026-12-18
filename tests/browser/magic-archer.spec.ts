import { test, expect } from "@playwright/test";
import { waitForOpening } from "./battle-ready";

test("Triple Threat renders the decoy and three Hero arrows in a live match", async ({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem("browser-royale.profile.v1",JSON.stringify({
      version:1, seenTutorial:true, sound:false, music:false, hero:"magic-archer",
      deck:["magic-archer","archers","giant","musketeer","mini-pekka","fireball","arrows","goblins"],
    }));
  });
  await page.goto("/");
  await page.evaluate(()=>{ Math.random=()=>0; });
  await page.locator("#battle-button").click();
  await waitForOpening(page);
  await page.locator('#hand [data-native-card="magic-archer"]').click();
  const point=await page.evaluate(()=>(window as any).__arena.project(4,18.5));
  await page.mouse.click(point.x,point.y);
  const button=page.locator('[data-ability="magic-archer"]');
  await expect(button).toBeEnabled({timeout:15000});
  const arrows=()=>page.evaluate(()=>(window as any).__arena.state.projectileArtwork
    .filter((s:any)=>s.visible && s.sprites.some((p:any)=>p.name==="vmc_magicarcher_hero_projectile_arrow")).length);
  await expect.poll(arrows,{timeout:16000,intervals:[60]}).toBe(1);
  await button.click();
  await expect.poll(()=>page.evaluate(()=>(window as any).__arena.state.matchArt.heroUnits.map((u:any)=>u.atlas)))
    .toContain("hero-magic-archer-decoy-0.webp");
  await expect.poll(arrows,{timeout:12000,intervals:[60]}).toBe(3);
});
