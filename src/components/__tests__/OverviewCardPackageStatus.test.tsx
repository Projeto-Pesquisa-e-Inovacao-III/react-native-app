import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import OverviewCardPackageStatus from "../OverviewCardPackageStatus";

const originalTimezone = process.env.TZ;

describe("OverviewCardPackageStatus", () => {
  beforeEach(() => {
    process.env.TZ = "America/Sao_Paulo";
    jest.useFakeTimers().setSystemTime(new Date("2026-12-04T12:00:00-03:00"));
  });

  afterEach(() => {
    jest.useRealTimers();
    if (originalTimezone === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = originalTimezone;
    }
  });

  it("exibe data de expiração sem recuar um dia por conversão UTC", async () => {
    await render(
      <OverviewCardPackageStatus
        actualPlan={{ nome: "Plano Fit Flex", dataExpiracao: "2026-12-04" }}
      />,
    );

    expect(screen.getByText("Expira em 04/12/26")).toBeOnTheScreen();
    expect(screen.getByText("0 dias")).toBeOnTheScreen();
  });

  it("apresenta o estado sem plano e só mostra a ação quando há navegação disponível", async () => {
    const onPackages = jest.fn();
    await render(<OverviewCardPackageStatus />);

    expect(screen.getByText("Nenhum plano ativo")).toBeOnTheScreen();
    expect(
      screen.getByText("Escolha um plano para liberar agendamentos e acompanhar suas aulas."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Ver planos")).not.toBeOnTheScreen();

    await render(<OverviewCardPackageStatus onPackages={onPackages} />);
    await fireEvent.press(screen.getByRole("button", { name: "Ver planos" }));

    expect(onPackages).toHaveBeenCalledTimes(1);
  });
});
