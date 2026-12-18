import { test, expect } from "@playwright/test";
import { waitForOpening } from "./battle-ready";

for (const hero of ["ice-golem","valkyrie","electro-wizard","giant","ice-wizard","balloon","mega-minion","barbarian-barrel"]) {
  test(`${hero} shows its active Hero effect and returns to normal`, async ({page})=>{
    await page.addInitScript((hero)=>{
      localStorage.setItem("browser-royale.profile.v1",JSON.stringify({
        version:1, seenTutorial:true, sound:false, music:false, hero,
        deck:[hero,"archers",hero==="giant"?"knight":"giant","musketeer","mini-pekka","fireball","arrows","goblins"],
      }));
    },hero);
    await page.goto("/");
    await page.evaluate(()=>{ Math.random=()=>0; });
    await page.locator("#battle-button").click();
    await waitForOpening(page);
    await page.locator(`#hand [data-native-card="${hero}"]`).click();
    const point=await page.evaluate(()=>(window as any).__arena.project(4,23));
    await page.mouse.click(point.x,point.y);
    const button=page.locator(`[data-ability="${hero}"]`);
    await expect(button).toBeEnabled({timeout:15000});
    if(hero==="mega-minion") {
      await expect(button).toHaveAttribute("aria-label",/, target /);
      await expect(page.locator(".warp-marker[data-mark=target]")).toBeVisible();
    }
    if (hero==="barbarian-barrel") {
      await expect(button).toHaveAttribute("aria-label",/queue before deployment/);
      await expect.poll(()=>page.evaluate(()=>(window as any).__arena.state.extraSpellAreas
        .some((s:any)=>s.clip==="barb_barrel_roll_projectile_blue" && s.visible)),{intervals:[50]}).toBe(true);
    }
    await button.click();
    if(hero==="barbarian-barrel") {
      const atlas=()=>page.evaluate(()=>(window as any).__arena.state.matchArt.heroUnits[0]?.atlas);
      await expect.poll(atlas,{intervals:[80]}).toBe("hero-barbarian-barrel-roll-0.webp");
      await expect.poll(atlas,{intervals:[80]}).toBe("hero-barbarian-barrel-off-0.webp");
    } else if(hero==="mega-minion") {
      const origin=page.locator(".warp-marker[data-mark=origin]");
      await expect(origin).toBeVisible();
      await origin.evaluate(img=>(img as HTMLImageElement).decode());
      await expect(origin).toBeHidden({timeout:10000});
    } else if (hero==="ice-golem") {
      const scale=()=>page.evaluate(()=>(window as any).__arena.state.snowstormAreas[0]?.scale);
      await expect.poll(scale,{intervals:[80]}).toBeCloseTo(4/3);
      await expect.poll(scale,{timeout:10000}).toBeUndefined();
    } else if (hero==="balloon") {
      const gliding=()=>page.evaluate(()=>(window as any).__arena.state.projectileArtwork
        .some((e:any)=>e.visible && e.sprites.some((s:any)=>s.name==="hero-balloon-drop-0.webp")));
      await expect.poll(gliding,{intervals:[60]}).toBe(true);
      const landed=()=>page.evaluate(()=>(window as any).__arena.state.matchArt.heroUnits
        .some((e:any)=>e.atlas==="hero-balloon-skydiver-0.webp"));
      await expect.poll(landed,{timeout:10000}).toBe(true);
      expect(await gliding()).toBe(false);
    } else if (hero==="ice-wizard") {
      await expect(button).toBeDisabled();
      await expect(button).toHaveAttribute("aria-label",/waiting for a slowed enemy/);
      const snowman=()=>page.evaluate(()=>(window as any).__arena.state.matchArt.heroUnits
        .some((e:any)=>e.atlas==="hero-ice-wizard-snowman-0.webp"));
      await expect.poll(snowman,{intervals:[100],timeout:20000}).toBe(true);
      await expect(button).toHaveCount(0);
      await expect.poll(snowman,{timeout:12000}).toBe(false);
    } else if (hero==="giant") {
      await expect(button).toBeDisabled();
      await expect(button).toHaveAttribute("aria-label",/waiting for an enemy troop/);
      const atlas=()=>page.evaluate(()=>(window as any).__arena.state.matchArt.heroUnits[0]?.atlas);
      await expect.poll(atlas,{intervals:[80],timeout:18000}).toBe("hero-giant-hurl-0.webp");
      await expect(button).toHaveCount(0);
      await expect.poll(atlas).toBe("hero-giant-0.webp");
    } else if (hero==="electro-wizard") {
      const atlas=()=>page.evaluate(()=>(window as any).__arena.state.matchArt.heroUnits[0]?.atlas);
      await expect(button).toBeDisabled();
      await expect.poll(atlas,{intervals:[80]}).toBe("hero-electro-wizard-skill-0.webp");
      await expect(button).toHaveAttribute("data-charges",/^[1-3]s$/);
      await expect.poll(atlas,{timeout:10000}).toBe("hero-electro-wizard-0.webp");
      await expect(button).toHaveAttribute("aria-label",/used$/);
    } else {
      await expect(button).toBeDisabled();
      await expect(button).toHaveAttribute("aria-label",/waiting for a ground target/);
      const atlas=()=>page.evaluate(()=>(window as any).__arena.state.matchArt.heroUnits[0]?.atlas);
      await expect.poll(atlas).toBe("hero-valkyrie-whirlwind-0.webp");
      await expect(button).toHaveCount(0,{timeout:15000});
      await expect.poll(atlas,{timeout:12000}).toBe("hero-valkyrie-0.webp");
    }
  });
}
